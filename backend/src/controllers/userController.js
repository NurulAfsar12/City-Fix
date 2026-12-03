import bcrypt from "bcryptjs";
import { sql } from "../config/db.js";
import { notFound, publicUser, validationError } from "../utils/helpers.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function index(req, res) {
    if (req.user.role !== "admin") {
        return res.status(403).json({ success: false, message: "Only admins can view users." });
    }

    const role = typeof req.query.role === "string" ? req.query.role.trim() : "";
    const rows = role && ["citizen", "admin", "worker"].includes(role)
        ? await sql`
            SELECT id, name, email, phone, role, is_chief_admin, profile_image, is_removed, created_at, updated_at
            FROM users WHERE role = ${role}
            ORDER BY is_chief_admin DESC, created_at DESC
        `
        : await sql`
            SELECT id, name, email, phone, role, is_chief_admin, profile_image, is_removed, created_at, updated_at
            FROM users
            ORDER BY is_chief_admin DESC, created_at DESC
        `;

    return res.json({ success: true, message: "Users retrieved successfully.", users: rows });
}

export async function createAdmin(req, res) {
    if (req.user.role !== "admin" || !req.user.is_chief_admin) {
        return res.status(403).json({
            success: false,
            message: "Only the Chief Admin can add new admins.",
        });
    }

    const body = req.body ?? {};
    const errors = [];

    const name = typeof body.name === "string" ? body.name.trim() : "";
    const cleanEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!name || name.length > 100) {
        errors.push("The name field is required and must not exceed 100 characters.");
    }

    if (!cleanEmail || cleanEmail.length > 150 || !EMAIL_RE.test(cleanEmail)) {
        errors.push("A valid email address is required.");
    }

    if (!phone) {
        errors.push("The phone field is required.");
    } else if (phone.length > 20) {
        errors.push("The phone must not exceed 20 characters.");
    }

    if (!password) {
        errors.push("The password field is required.");
    }

    if (errors.length > 0) {
        return validationError(res, errors);
    }

    const existing = await sql`SELECT id FROM users WHERE email = ${cleanEmail} LIMIT 1`;
    if (existing.length > 0) {
        return validationError(res, ["The email has already been taken."]);
    }

    const hashed = await bcrypt.hash(password, 12);
    const rows = await sql`
        INSERT INTO users (name, email, phone, password, role, is_chief_admin)
        VALUES (${name}, ${cleanEmail}, ${phone}, ${hashed}, 'admin', false)
        RETURNING id, name, email, phone, secondary_phone, role, is_chief_admin, profile_image, created_at, updated_at
    `;

    return res.status(201).json({
        success: true,
        message: "Admin created successfully.",
        user: publicUser(rows[0]),
    });
}

export async function show(req, res) {
    if (req.user.role !== "admin") {
        return res.status(403).json({ success: false, message: "Only admins can view user profiles." });
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return notFound(res, "User");

    const rows = await sql`
        SELECT id, name, email, phone, secondary_phone, role, is_chief_admin, profile_image, is_removed, removed_at, created_at, updated_at
        FROM users WHERE id = ${id} LIMIT 1
    `;
    if (rows.length === 0) return notFound(res, "User");

    const user = rows[0];
    const [reportStats] = await sql`
        SELECT
            COUNT(*)::int AS total_reports,
            COUNT(*) FILTER (WHERE status = 'resolved')::int AS resolved_reports
        FROM reports WHERE user_id = ${id}
    `;
    const [assignmentStats] = await sql`
        SELECT
            COUNT(*)::int AS total_assignments,
            COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_assignments
        FROM assignments WHERE worker_id = ${id}
    `;

    return res.json({
        success: true,
        user,
        stats: {
            total_reports: reportStats?.total_reports ?? 0,
            resolved_reports: reportStats?.resolved_reports ?? 0,
            total_assignments: assignmentStats?.total_assignments ?? 0,
            completed_assignments: assignmentStats?.completed_assignments ?? 0,
        },
    });
}

export async function remove(req, res) {
    if (req.user.role !== "admin") {
        return res.status(403).json({ success: false, message: "Only admins can remove users." });
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return notFound(res, "User");
    if (id === req.user.id) {
        return res.status(400).json({ success: false, message: "You cannot remove your own account." });
    }

    const rows = await sql`SELECT id, role, is_chief_admin, is_removed FROM users WHERE id = ${id} LIMIT 1`;
    if (rows.length === 0) return notFound(res, "User");
    if (rows[0].is_chief_admin) {
        return res.status(400).json({ success: false, message: "Chief Admin account cannot be removed." });
    }
    if (rows[0].role === "admin" && !req.user.is_chief_admin) {
        return res.status(403).json({ success: false, message: "Only Chief Admin can remove another admin." });
    }
    if (rows[0].is_removed) {
        return res.json({ success: true, message: "User is already removed." });
    }

    await sql`UPDATE users SET is_removed = true, removed_at = NOW(), updated_at = NOW() WHERE id = ${id}`;
    return res.json({ success: true, message: "User removed successfully. They can no longer log in or register with this email." });
}
