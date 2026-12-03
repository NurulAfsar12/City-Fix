import fs from "node:fs";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import multer from "multer";
import { sql } from "../config/db.js";
import {
    attachReportRelations,
    getReportWithRelations,
    isValidPriority,
    normalizePriority,
    notFound,
    validationError,
} from "../utils/helpers.js";
import { notifyAdmins } from "../utils/notifications.js";
import { getAutoAssignDelayMinutes } from "../utils/autoAssign.js";

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, path.join(process.cwd(), "uploads", "reports")),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${Date.now()}-${randomBytes(6).toString("hex")}${ext}`);
    },
});

const imageFilter = (_req, file, cb) => {
    const allowed = [".jpg", ".jpeg", ".png", ".gif", ".webp"];

    if (!allowed.includes(path.extname(file.originalname).toLowerCase())) {
        return cb(new Error("The image must be a file of type: jpg, jpeg, png, gif, webp."));
    }

    cb(null, true);
};

export const reportImageUpload = multer({
    storage,
    fileFilter: imageFilter,
    limits: { fileSize: 5 * 1024 * 1024 },
});

function hashFile(filePath) {
    return createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function removeUploadedFile(file) {
    if (file?.path && fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
    }
}

async function listReports(userId = null) {
    const rows = userId
        ? await sql`
            SELECT
                r.*,
                c.id AS category_id_rel,
                c.name AS category_name,
                c.slug AS category_slug,
                c.icon AS category_icon,
                u.id AS user_id_rel,
                u.name AS user_name,
                u.email AS user_email,
                a.id AS assignment_id_rel,
                a.status AS assignment_status,
                w.id AS worker_id_rel,
                w.name AS worker_name,
                w.email AS worker_email
            FROM reports r
            LEFT JOIN categories c ON c.id = r.category_id
            LEFT JOIN users u ON u.id = r.user_id
            LEFT JOIN LATERAL (
                SELECT id, status, worker_id
                FROM assignments
                WHERE report_id = r.id AND status <> 'cancelled'
                ORDER BY created_at DESC, id DESC
                LIMIT 1
            ) a ON true
            LEFT JOIN users w ON w.id = COALESCE(a.worker_id, r.assigned_worker_id)
            WHERE r.user_id = ${userId}
            ORDER BY r.created_at DESC
        `
        : await sql`
            SELECT
                r.*,
                c.id AS category_id_rel,
                c.name AS category_name,
                c.slug AS category_slug,
                c.icon AS category_icon,
                u.id AS user_id_rel,
                u.name AS user_name,
                u.email AS user_email,
                a.id AS assignment_id_rel,
                a.status AS assignment_status,
                w.id AS worker_id_rel,
                w.name AS worker_name,
                w.email AS worker_email
            FROM reports r
            LEFT JOIN categories c ON c.id = r.category_id
            LEFT JOIN users u ON u.id = r.user_id
            LEFT JOIN LATERAL (
                SELECT id, status, worker_id
                FROM assignments
                WHERE report_id = r.id AND status <> 'cancelled'
                ORDER BY created_at DESC, id DESC
                LIMIT 1
            ) a ON true
            LEFT JOIN users w ON w.id = COALESCE(a.worker_id, r.assigned_worker_id)
            ORDER BY r.created_at DESC
        `;

    return rows.map(attachReportRelations);
}

export async function index(req, res) {
    const scopedToOwner = req.user.role === "citizen" ? req.user.id : null;
    const reports = await listReports(scopedToOwner);

    return res.json({
        success: true,
        message: "Reports retrieved successfully.",
        reports,
    });
}

export async function store(req, res) {
    const errors = [];
    const body = req.body ?? {};
    const categoryId = Number(body.category_id);
    const areaId = body.area_id ? Number(body.area_id) : null;

    if (!body.category_id || Number.isNaN(categoryId)) {
        errors.push("The category field is required.");
    } else {
        const exists = await sql`SELECT id FROM categories WHERE id = ${categoryId} LIMIT 1`;
        if (exists.length === 0) errors.push("The selected category is invalid.");
    }

    if (areaId && !Number.isNaN(areaId)) {
        const exists = await sql`SELECT id FROM areas WHERE id = ${areaId} AND is_active = true LIMIT 1`;
        if (exists.length === 0) errors.push("The selected area is invalid.");
    }

    const cityCorporation = typeof body.city_corporation === "string" ? body.city_corporation.trim() : "";
    const thana = typeof body.thana === "string" ? body.thana.trim() : "";
    const ward = typeof body.ward === "string" ? body.ward.trim() : "";

    if (!cityCorporation) errors.push("The city corporation field is required.");
    if (!thana) errors.push("The thana/area field is required.");
    if (!ward) errors.push("The ward number field is required.");

    if (!body.title || typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 255) {
        errors.push("The title field is required and must not exceed 255 characters.");
    }

    if (!body.description || typeof body.description !== "string" || !body.description.trim()) {
        errors.push("The description field is required.");
    }

    if (!body.location || typeof body.location !== "string" || !body.location.trim() || body.location.trim().length > 500) {
        errors.push("The location field is required and must not exceed 500 characters.");
    }

    if (!req.file) {
        errors.push("Please upload a photo of the issue.");
    }

    if (errors.length > 0) {
        removeUploadedFile(req.file);
        return validationError(res, errors);
    }

    const priorityInput = typeof body.priority === "string" && body.priority.trim()
        ? body.priority.trim().toLowerCase()
        : null;

    if (priorityInput && !isValidPriority(priorityInput)) {
        return validationError(res, ["The selected priority is invalid."]);
    }

    const normalizedLocation = body.location.trim().replace(/\s+/g, " ");

    const duplicate = await sql`
        SELECT id FROM reports
        WHERE category_id = ${categoryId}
          AND LOWER(TRIM(COALESCE(city_corporation, ''))) = LOWER(${cityCorporation})
          AND LOWER(TRIM(COALESCE(thana, ''))) = LOWER(${thana})
          AND LOWER(TRIM(COALESCE(ward, ''))) = LOWER(${ward})
          AND LOWER(REGEXP_REPLACE(TRIM(location), '[[:space:]]+', ' ', 'g')) = LOWER(${normalizedLocation})
          AND status NOT IN ('resolved', 'rejected')
        LIMIT 1
    `;

    if (duplicate.length > 0) {
        removeUploadedFile(req.file);
        return res.status(409).json({
            success: false,
            message: "Duplicate report: an active issue with the same category and exact location has already been reported.",
        });
    }

    let imagePath = null;
    let imageHash = null;
    if (req.file) {
        imageHash = hashFile(req.file.path);
        const imageDuplicate = await sql`
            SELECT id FROM reports
            WHERE image_hash = ${imageHash}
            LIMIT 1
        `;
        if (imageDuplicate.length > 0) {
            removeUploadedFile(req.file);
            return res.status(409).json({
                success: false,
                message: "Duplicate report: this image matches a previously submitted report.",
            });
        }
        imagePath = `/uploads/reports/${req.file.filename}`;
    }

    const autoAssignAt = new Date(Date.now() + getAutoAssignDelayMinutes() * 60 * 1000);

    const rows = await sql`
        INSERT INTO reports (user_id, category_id, area_id, city_corporation, thana, ward, title, description, location, image, image_hash, status, priority, auto_assign_at)
        VALUES (
            ${req.user.id},
            ${categoryId},
            ${areaId && !Number.isNaN(areaId) ? areaId : null},
            ${cityCorporation},
            ${thana},
            ${ward},
            ${body.title.trim()},
            ${body.description.trim()},
            ${body.location.trim()},
            ${imagePath},
            ${imageHash},
            'pending',
            ${priorityInput ? normalizePriority(priorityInput) : "medium"},
            ${autoAssignAt}
        )
        RETURNING id
    `;

    const report = await getReportWithRelations(sql, rows[0].id);

    await notifyAdmins(sql, {
        reportId: report.id,
        title: "New Report Submitted",
        message: `A new ${report.category?.name ?? "civic"} report "${report.title}" was submitted in ${cityCorporation}, ${thana}, Ward ${ward}. Auto-assigns in ${getAutoAssignDelayMinutes()} minutes unless assigned manually.`,
        type: "new_report",
    });

    return res.status(201).json({
        success: true,
        message: "Report submitted successfully.",
        report,
    });
}

export async function show(req, res) {
    const reportId = Number(req.params.report);

    if (!Number.isInteger(reportId)) {
        return notFound(res, "Report");
    }

    const report = await getReportWithRelations(sql, reportId);

    if (!report) {
        return notFound(res, "Report");
    }

    if (req.user.role === "citizen" && report.user_id !== req.user.id) {
        return res.status(403).json({
            success: false,
            message: "You are not authorized to view this report.",
        });
    }

    return res.json({
        success: true,
        message: "Report retrieved successfully.",
        report,
    });
}

export async function update(req, res) {
    const reportId = Number(req.params.report);

    if (!Number.isInteger(reportId)) {
        return notFound(res, "Report");
    }

    const existing = await sql`SELECT * FROM reports WHERE id = ${reportId} LIMIT 1`;

    if (existing.length === 0) {
        return res.status(404).json({
            success: false,
            message: "Report not found.",
        });
    }

    const report = existing[0];

    if (req.user.role === "citizen" && report.user_id !== req.user.id) {
        return res.status(403).json({
            success: false,
            message: "You are not authorized to update this report.",
        });
    }

    const body = req.body ?? {};
    const errors = [];

    if ("category_id" in body) {
        const categoryId = Number(body.category_id);

        if (Number.isNaN(categoryId)) {
            errors.push("The selected category is invalid.");
        } else {
            const exists = await sql`SELECT id FROM categories WHERE id = ${categoryId} LIMIT 1`;

            if (exists.length === 0) {
                errors.push("The selected category is invalid.");
            }
        }
    }

    if ("title" in body && (typeof body.title !== "string" || !body.title.trim() || body.title.trim().length > 255)) {
        errors.push("The title must be a string and must not exceed 255 characters.");
    }

    if ("description" in body && typeof body.description !== "string") {
        errors.push("The description must be a string.");
    }

    if ("location" in body && (typeof body.location !== "string" || !body.location.trim() || body.location.trim().length > 500)) {
        errors.push("The location must be a string and must not exceed 500 characters.");
    }

    if ("priority" in body && !isValidPriority(String(body.priority).trim().toLowerCase())) {
        errors.push("The selected priority is invalid.");
    }

    if (errors.length > 0) {
        return validationError(res, errors);
    }

    await sql`
        UPDATE reports
        SET
            category_id = COALESCE(${"category_id" in body ? Number(body.category_id) : null}, category_id),
            title = COALESCE(${"title" in body ? body.title.trim() : null}, title),
            description = COALESCE(${"description" in body ? body.description : null}, description),
            location = COALESCE(${"location" in body ? body.location.trim() : null}, location),
            priority = COALESCE(${"priority" in body ? normalizePriority(String(body.priority).trim().toLowerCase()) : null}, priority),
            updated_at = NOW()
        WHERE id = ${reportId}
    `;

    const fresh = await getReportWithRelations(sql, reportId);

    return res.json({
        success: true,
        message: "Report updated successfully.",
        report: fresh,
    });
}

export async function updateStatus(req, res) {
    if (req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Only admins can update report status.",
        });
    }

    const reportId = Number(req.params.report);

    if (!Number.isInteger(reportId)) {
        return notFound(res, "Report");
    }

    const status = String(req.body?.status ?? "");

    if (!["pending", "in_progress", "resolved"].includes(status)) {
        return validationError(res, ["The selected status is invalid."]);
    }

    const existing = await sql`SELECT * FROM reports WHERE id = ${reportId} LIMIT 1`;

    if (existing.length === 0) {
        return res.status(404).json({
            success: false,
            message: "Report not found.",
        });
    }

    const resolvedAt = status === "resolved" ? new Date() : null;

    await sql`
        UPDATE reports
        SET status = ${status},
            resolved_at = ${resolvedAt},
            completed_at = COALESCE(${resolvedAt}, completed_at),
            auto_assign_at = CASE WHEN ${status} <> 'pending' THEN NULL ELSE auto_assign_at END,
            updated_at = NOW()
        WHERE id = ${reportId}
    `;

    const fresh = await getReportWithRelations(sql, reportId);

    return res.json({
        success: true,
        message: "Report status updated successfully.",
        report: fresh,
    });
}

export async function destroy(req, res) {
    if (req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Only admins can delete reports.",
        });
    }

    const reportId = Number(req.params.report);

    if (!Number.isInteger(reportId)) {
        return notFound(res, "Report");
    }

    const deleted = await sql`
        DELETE FROM reports
        WHERE id = ${reportId}
        RETURNING id
    `;

    if (deleted.length === 0) {
        return res.status(404).json({
            success: false,
            message: "Report not found.",
        });
    }

    return res.json({
        success: true,
        message: "Report deleted successfully.",
    });
}
