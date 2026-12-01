import { sql } from "../config/db.js";
import { notFound } from "../utils/helpers.js";

export async function index(req, res) {
    if (req.user.role !== "admin") {
        return res.status(403).json({ success: false, message: "Only admins can view users." });
    }

    const role = typeof req.query.role === "string" ? req.query.role.trim() : "";
    const rows = role && ["citizen", "admin", "worker"].includes(role)
        ? await sql`
            SELECT id, name, email, phone, role, profile_image, is_removed, created_at, updated_at
            FROM users WHERE role = ${role}
            ORDER BY created_at DESC
        `
        : await sql`
            SELECT id, name, email, phone, role, profile_image, is_removed, created_at, updated_at
            FROM users
            ORDER BY created_at DESC
        `;

    return res.json({ success: true, message: "Users retrieved successfully.", users: rows });
}

export async function show(req, res) {
    if (req.user.role !== "admin") {
        return res.status(403).json({ success: false, message: "Only admins can view user profiles." });
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return notFound(res, "User");

    const rows = await sql`
        SELECT id, name, email, phone, role, profile_image, is_removed, removed_at, created_at, updated_at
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

    const rows = await sql`SELECT id, role, is_removed FROM users WHERE id = ${id} LIMIT 1`;
    if (rows.length === 0) return notFound(res, "User");
    if (rows[0].role === "admin") {
        return res.status(400).json({ success: false, message: "Admin accounts cannot be removed here." });
    }
    if (rows[0].is_removed) {
        return res.json({ success: true, message: "User is already removed." });
    }

    await sql`UPDATE users SET is_removed = true, removed_at = NOW(), updated_at = NOW() WHERE id = ${id}`;
    return res.json({ success: true, message: "User removed successfully. They can no longer log in or register with this email." });
}
