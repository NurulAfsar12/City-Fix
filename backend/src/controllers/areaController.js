import { sql } from "../config/db.js";

export async function index(req, res) {
    const rows = await sql`
        SELECT id, name, slug, created_at, updated_at
        FROM areas
        WHERE is_active = true
        ORDER BY name ASC
    `;

    return res.json({
        success: true,
        message: "Areas retrieved successfully.",
        areas: rows,
    });
}
