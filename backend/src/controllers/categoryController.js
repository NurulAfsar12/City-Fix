import { sql } from "../config/db.js";
import { validationError } from "../utils/helpers.js";

function toSlug(name) {
    return name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
}

export async function index(req, res) {
    const rows = await sql`
        SELECT id, name, slug, description, icon, is_active, created_at, updated_at
        FROM categories
        WHERE is_active = true
        ORDER BY name ASC
    `;

    return res.json({
        success: true,
        message: "Categories retrieved successfully.",
        categories: rows,
    });
}

export async function store(req, res) {
    if (req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Only admins can create categories.",
        });
    }

    const body = req.body ?? {};
    const errors = [];

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description =
        typeof body.description === "string" && body.description.trim()
            ? body.description.trim()
            : null;
    const icon =
        typeof body.icon === "string" && body.icon.trim()
            ? body.icon.trim().slice(0, 50)
            : "other";

    if (!name || name.length > 100) {
        errors.push("The category name is required and must not exceed 100 characters.");
    }

    const slug = toSlug(name);
    if (name && !slug) {
        errors.push("The category name must contain alphanumeric characters.");
    }

    if (errors.length > 0) {
        return validationError(res, errors);
    }

    const existing = await sql`
        SELECT id FROM categories
        WHERE slug = ${slug} OR LOWER(name) = LOWER(${name})
        LIMIT 1
    `;

    if (existing.length > 0) {
        return validationError(res, ["A category with this name already exists."]);
    }

    const rows = await sql`
        INSERT INTO categories (name, slug, description, icon, is_active)
        VALUES (${name}, ${slug}, ${description}, ${icon}, true)
        RETURNING id, name, slug, description, icon, is_active, created_at, updated_at
    `;

    return res.status(201).json({
        success: true,
        message: "Category created successfully.",
        category: rows[0],
    });
}
