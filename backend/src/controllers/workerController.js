import bcrypt from "bcryptjs";
import { sql } from "../config/db.js";
import { publicUser, validationError } from "../utils/helpers.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function index(req, res) {
    const workers = await sql`
        SELECT id, name, email, phone
        FROM users
        WHERE role = 'worker'
        ORDER BY name ASC
    `;

    const assigned = await sql`
        SELECT wc.worker_id, c.id AS category_id, c.name AS category_name, c.slug AS category_slug, c.icon AS category_icon
        FROM worker_categories wc
        JOIN categories c ON c.id = wc.category_id
        ORDER BY c.name ASC
    `;

    const assignedAreas = await sql`
        SELECT wa.worker_id, a.id AS area_id, a.name AS area_name, a.slug AS area_slug
        FROM worker_areas wa
        JOIN areas a ON a.id = wa.area_id
        ORDER BY a.name ASC
    `;

    const byWorker = new Map(workers.map((worker) => [worker.id, []]));
    const byWorkerAreas = new Map(workers.map((worker) => [worker.id, []]));

    for (const row of assigned) {
        byWorker.get(row.worker_id)?.push({
            id: row.category_id,
            name: row.category_name,
            slug: row.category_slug,
            icon: row.category_icon,
        });
    }

    for (const row of assignedAreas) {
        byWorkerAreas.get(row.worker_id)?.push({
            id: row.area_id,
            name: row.area_name,
            slug: row.area_slug,
        });
    }

    const payload = workers.map((worker) => ({
        ...worker,
        categories: byWorker.get(worker.id) ?? [],
        areas: byWorkerAreas.get(worker.id) ?? [],
    }));

    return res.json({
        success: true,
        message: "Workers retrieved successfully.",
        workers: payload,
    });
}

export async function store(req, res) {
    if (req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Only admin can create workers.",
        });
    }

    const body = req.body ?? {};
    const errors = [];

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const cleanEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const phone = typeof body.phone === "string" && body.phone.trim() ? body.phone.trim() : null;
    const password = typeof body.password === "string" ? body.password : "";
    const categoryIds = Array.isArray(body.categories)
        ? [...new Set(body.categories.map(Number))]
        : [];
    const areaIds = Array.isArray(body.areas)
        ? [...new Set(body.areas.map(Number))]
        : [];

    if (!name || name.length > 100) {
        errors.push("The name field is required and must not exceed 100 characters.");
    }

    if (!cleanEmail || cleanEmail.length > 150 || !EMAIL_RE.test(cleanEmail)) {
        errors.push("A valid email address is required.");
    }

    if (phone && phone.length > 20) {
        errors.push("The phone must not exceed 20 characters.");
    }

    if (password.length < 8) {
        errors.push("The password must be at least 8 characters.");
    }

    if (
        categoryIds.some(
            (id) => !Number.isInteger(id) || id <= 0
        )
    ) {
        errors.push("The selected categories are invalid.");
    }

    if (
        areaIds.some(
            (id) => !Number.isInteger(id) || id <= 0
        )
    ) {
        errors.push("The selected areas are invalid.");
    }

    if (errors.length > 0) {
        return validationError(res, errors);
    }

    const existing = await sql`SELECT id FROM users WHERE email = ${cleanEmail} LIMIT 1`;

    if (existing.length > 0) {
        return validationError(res, ["The email has already been taken."]);
    }

    if (categoryIds.length > 0) {
        const categories = await sql`
            SELECT id FROM categories
            WHERE id = ANY(${categoryIds}::int[]) AND is_active = true
        `;

        if (categories.length !== categoryIds.length) {
            return validationError(res, ["One or more selected categories are invalid."]);
        }
    }

    if (areaIds.length > 0) {
        const areas = await sql`
            SELECT id FROM areas
            WHERE id = ANY(${areaIds}::int[]) AND is_active = true
        `;

        if (areas.length !== areaIds.length) {
            return validationError(res, ["One or more selected areas are invalid."]);
        }
    }

    const hashed = await bcrypt.hash(password, 12);

    const rows = await sql`
        INSERT INTO users (name, email, phone, password, role)
        VALUES (${name}, ${cleanEmail}, ${phone}, ${hashed}, 'worker')
        RETURNING id, name, email, phone, role, profile_image, created_at, updated_at
    `;

    const worker = rows[0];

    for (const categoryId of categoryIds) {
        await sql`
            INSERT INTO worker_categories (worker_id, category_id)
            VALUES (${worker.id}, ${categoryId})
            ON CONFLICT (worker_id, category_id) DO NOTHING
        `;
    }

    for (const areaId of areaIds) {
        await sql`
            INSERT INTO worker_areas (worker_id, area_id)
            VALUES (${worker.id}, ${areaId})
            ON CONFLICT (worker_id, area_id) DO NOTHING
        `;
    }

    const categories = await sql`
        SELECT c.id, c.name, c.slug, c.icon
        FROM worker_categories wc
        JOIN categories c ON c.id = wc.category_id
        WHERE wc.worker_id = ${worker.id}
        ORDER BY c.name ASC
    `;

    const areas = await sql`
        SELECT a.id, a.name, a.slug
        FROM worker_areas wa
        JOIN areas a ON a.id = wa.area_id
        WHERE wa.worker_id = ${worker.id}
        ORDER BY a.name ASC
    `;

    return res.status(201).json({
        success: true,
        message: "Worker created successfully.",
        worker: {
            ...publicUser(worker),
            categories,
            areas,
        },
    });
}
