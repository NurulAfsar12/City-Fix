import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import multer from "multer";
import { sql } from "../config/db.js";
import {
    attachAssignmentRelations,
    getAssignmentWithRelations,
    notFound,
    validationError,
} from "../utils/helpers.js";
import { createNotification, notifyAdmins } from "../utils/notifications.js";

const resolutionStorage = multer.diskStorage({
    destination: (_req, _file, cb) => {
        const dir = path.join(process.cwd(), "uploads", "resolutions");
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
    },
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${Date.now()}-${randomBytes(6).toString("hex")}${ext}`);
    },
});

const resolutionImageFilter = (_req, file, cb) => {
    const allowed = [".jpg", ".jpeg", ".png", ".gif", ".webp"];
    if (!allowed.includes(path.extname(file.originalname).toLowerCase())) {
        return cb(new Error("The resolution proof image must be a file of type: jpg, jpeg, png, gif, webp."));
    }
    cb(null, true);
};

export const resolutionImageUpload = multer({
    storage: resolutionStorage,
    fileFilter: resolutionImageFilter,
    limits: { fileSize: 5 * 1024 * 1024 },
});

async function listAssignments(workerId = null) {
    const filterQuery = workerId ? sql`WHERE a.worker_id = ${workerId}` : sql``;

    const rows = await sql`
        SELECT
            a.*,
            r.id AS report_id_rel,
            r.user_id AS report_user_id,
            r.category_id AS report_category_id,
            r.title AS report_title,
            r.description AS report_description,
            r.location AS report_location,
            r.image AS report_image,
            r.status AS report_status,
            r.priority AS report_priority,
            r.resolved_at AS report_resolved_at,
            r.created_at AS report_created_at,
            r.updated_at AS report_updated_at,
            w.id AS worker_id_rel,
            w.name AS worker_name,
            w.email AS worker_email,
            w.phone AS worker_phone
        FROM assignments a
        LEFT JOIN reports r ON r.id = a.report_id
        LEFT JOIN users w ON w.id = a.worker_id
        ${filterQuery}
        ORDER BY a.created_at DESC
    `;

    return rows.map(attachAssignmentRelations);
}

export async function index(req, res) {
    const scopedToWorker = req.user.role === "worker" ? req.user.id : null;
    const assignments = await listAssignments(scopedToWorker);

    return res.json({
        success: true,
        message: "Assignments retrieved successfully.",
        assignments,
    });
}

export async function store(req, res) {
    if (req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Only admin can assign reports.",
        });
    }

    const body = req.body ?? {};
    const errors = [];

    const reportId = Number(body.report_id);
    const workerId = Number(body.worker_id);

    if (!body.report_id || Number.isNaN(reportId)) {
        errors.push("The report field is required.");
    }

    if (!body.worker_id || Number.isNaN(workerId)) {
        errors.push("The worker field is required.");
    }

    if ("notes" in body && body.notes && (typeof body.notes !== "string" || body.notes.length > 2000)) {
        errors.push("The notes must not exceed 2000 characters.");
    }

    if (errors.length > 0) {
        return validationError(res, errors);
    }

    const workerRows = await sql`SELECT id, role FROM users WHERE id = ${workerId} LIMIT 1`;
    const worker = workerRows[0];

    if (!worker) {
        return validationError(res, ["The selected worker is invalid."]);
    }

    if (worker.role !== "worker") {
        return res.status(422).json({
            success: false,
            message: "Selected user is not a worker.",
        });
    }

    const reportRows = await sql`SELECT id, title, user_id FROM reports WHERE id = ${reportId} LIMIT 1`;
    const report = reportRows[0];

    if (!report) {
        return validationError(res, ["The selected report is invalid."]);
    }

    // Cancel any existing active assignment so admins can reassign later.
    await sql`
        UPDATE assignments
        SET status = 'cancelled',
            updated_at = NOW()
        WHERE report_id = ${reportId}
          AND status IN ('assigned', 'in_progress')
    `;

    const inserted = await sql`
        INSERT INTO assignments (report_id, worker_id, status, assigned_by, notes, assigned_at)
        VALUES (${reportId}, ${workerId}, 'assigned', ${req.user.id}, ${body.notes ?? null}, NOW())
        RETURNING id
    `;

    await sql`
        UPDATE reports
        SET status = 'assigned',
            assigned_worker_id = ${workerId},
            assigned_at = NOW(),
            auto_assign_at = NULL,
            updated_at = NOW()
        WHERE id = ${reportId}
    `;

    await createNotification(sql, {
        userId: worker.id,
        reportId: report.id,
        title: "New Report Assigned",
        message: `A new civic report has been assigned to you: "${report.title}".`,
        type: "assignment",
    });

    await createNotification(sql, {
        userId: report.user_id,
        reportId: report.id,
        title: "Report Assigned",
        message: `Your report "${report.title}" has been assigned to a field worker.`,
        type: "report_update",
    });

    const assignment = await getAssignmentWithRelations(sql, inserted[0].id);

    return res.status(201).json({
        success: true,
        message: "Report assigned successfully.",
        assignment,
    });
}

export async function show(req, res) {
    const assignmentId = Number(req.params.assignment);

    if (!Number.isInteger(assignmentId)) {
        return notFound(res, "Assignment");
    }

    const assignment = await getAssignmentWithRelations(sql, assignmentId);

    if (!assignment) {
        return notFound(res, "Assignment");
    }

    if (req.user.role === "worker" && assignment.worker_id !== req.user.id) {
        return res.status(403).json({
            success: false,
            message: "Unauthorized.",
        });
    }

    return res.json({
        success: true,
        message: "Assignment retrieved successfully.",
        assignment,
    });
}

export async function updateStatus(req, res) {
    if (!["admin", "worker"].includes(req.user.role)) {
        return res.status(403).json({
            success: false,
            message: "Unauthorized.",
        });
    }

    const assignmentId = Number(req.params.assignment);

    if (!Number.isInteger(assignmentId)) {
        return notFound(res, "Assignment");
    }

    const assignment = await getAssignmentWithRelations(sql, assignmentId);

    if (!assignment) {
        return notFound(res, "Assignment");
    }

    if (req.user.role === "worker" && assignment.worker_id !== req.user.id) {
        return res.status(403).json({
            success: false,
            message: "Unauthorized.",
        });
    }

    const status = String(req.body?.status ?? "");

    if (!["assigned", "in_progress", "completed"].includes(status)) {
        return validationError(res, ["The selected status is invalid."]);
    }

    if (status === "completed" && req.user.role === "worker" && !req.file) {
        return validationError(res, ["Please upload a resolution proof photo before completing."]);
    }

    const resolutionImagePath = req.file
        ? `/uploads/resolutions/${req.file.filename}`
        : null;

    const completedAt = status === "completed" ? new Date() : null;

    await sql`
        UPDATE assignments
        SET status = ${status},
            completed_at = COALESCE(${completedAt}, completed_at),
            updated_at = NOW()
        WHERE id = ${assignmentId}
    `;

    if (status === "in_progress") {
        await sql`
            UPDATE reports
            SET status = 'in_progress', updated_at = NOW()
            WHERE id = ${assignment.report_id}
        `;
    } else if (status === "completed") {
        await sql`
            UPDATE reports
            SET status = 'resolved',
                resolution_image = COALESCE(${resolutionImagePath}, resolution_image),
                completed_at = NOW(),
                resolved_at = NOW(),
                updated_at = NOW()
            WHERE id = ${assignment.report_id}
        `;
    }

    const messages = {
        assigned: `Your report "${assignment.report.title}" has been assigned.`,
        in_progress: `Work has started on your report "${assignment.report.title}".`,
        completed: `Your report "${assignment.report.title}" has been resolved.`,
    };

    await createNotification(sql, {
        userId: assignment.report.user_id,
        reportId: assignment.report_id,
        title: "Report Status Updated",
        message: messages[status] ?? "Your report status has been updated.",
        type: "report_update",
    });

    if (status === "completed") {
        const workerName = assignment.worker?.name || req.user.name || "A worker";
        await notifyAdmins(sql, {
            reportId: assignment.report_id,
            title: "Task Completed",
            message: `${workerName} completed the assigned report "${assignment.report.title}".`,
            type: "report_completed",
            excludeUserId: req.user.id,
        });
    }

    if (req.user.role === "admin") {
        await createNotification(sql, {
            userId: assignment.worker_id,
            reportId: assignment.report_id,
            title: "Assignment Status Updated",
            message: `Assignment for "${assignment.report.title}" is now ${status}.`,
            type: "assignment",
        });
    }

    const fresh = await getAssignmentWithRelations(sql, assignmentId);

    return res.json({
        success: true,
        message: "Report assignment status updated successfully.",
        assignment: fresh,
    });
}