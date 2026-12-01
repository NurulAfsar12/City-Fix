import { createNotification, notifyAdmins } from "./notifications.js";

export function getAutoAssignDelayMinutes() {
    const raw = Number(process.env.AUTO_ASSIGN_DELAY_MINUTES);
    return Number.isFinite(raw) && raw > 0 ? raw : 5;
}

async function findWorkerByLocation(sql, { areaId = null, cityCorporation = null, thana = null, categoryId = null }) {
    // 1. Match by city_corporation + thana (preferred 3-level location)
    if (cityCorporation && thana) {
        const rows = await sql`
            SELECT
                u.id,
                u.name,
                u.email,
                (
                    SELECT COUNT(*)::int
                    FROM assignments a
                    WHERE a.worker_id = u.id
                      AND a.status IN ('assigned', 'in_progress')
                ) AS active_count,
                CASE
                    WHEN EXISTS (
                        SELECT 1 FROM worker_categories wc
                        WHERE wc.worker_id = u.id AND wc.category_id = ${categoryId}
                    ) THEN 0
                    ELSE 1
                END AS category_rank
            FROM worker_thanas wt
            JOIN users u ON u.id = wt.worker_id AND u.role = 'worker' AND u.is_removed = false
            WHERE LOWER(wt.city_corporation) = LOWER(${cityCorporation})
              AND LOWER(wt.thana) = LOWER(${thana})
            ORDER BY active_count ASC, category_rank ASC, u.id ASC
            LIMIT 1
        `;
        if (rows[0]) return rows[0];
    }

    // 2. Fallback: match by area_id if report has area_id
    if (areaId) {
        const rows = await sql`
            SELECT
                u.id,
                u.name,
                u.email,
                (
                    SELECT COUNT(*)::int
                    FROM assignments a
                    WHERE a.worker_id = u.id
                      AND a.status IN ('assigned', 'in_progress')
                ) AS active_count,
                CASE
                    WHEN EXISTS (
                        SELECT 1 FROM worker_categories wc
                        WHERE wc.worker_id = u.id AND wc.category_id = ${categoryId}
                    ) THEN 0
                    ELSE 1
                END AS category_rank
            FROM worker_areas wa
            JOIN users u ON u.id = wa.worker_id AND u.role = 'worker' AND u.is_removed = false
            WHERE wa.area_id = ${areaId}
            ORDER BY active_count ASC, category_rank ASC, u.id ASC
            LIMIT 1
        `;
        if (rows[0]) return rows[0];
    }

    return null;
}

export async function processDueAutoAssignments(sql) {
    const dueReports = await sql`
        SELECT id, user_id, category_id, area_id, city_corporation, thana, title
        FROM reports
        WHERE status = 'pending'
          AND auto_assign_at IS NOT NULL
          AND auto_assign_at <= NOW()
        ORDER BY auto_assign_at ASC
    `;

    for (const report of dueReports) {
        const worker = await findWorkerByLocation(sql, {
            areaId: report.area_id,
            cityCorporation: report.city_corporation,
            thana: report.thana,
            categoryId: report.category_id,
        });

        if (!worker) {
            // Keep status PENDING and clear auto_assign_at so admins are notified once.
            const updated = await sql`
                UPDATE reports
                SET auto_assign_at = NULL, updated_at = NOW()
                WHERE id = ${report.id} AND status = 'pending'
                RETURNING id
            `;

            if (updated.length > 0) {
                const areaLabel = [report.city_corporation, report.thana].filter(Boolean).join(", ") || "this area";
                await notifyAdmins(sql, {
                    reportId: report.id,
                    title: "Manual Assignment Needed",
                    message: `No worker matches ${areaLabel} for report "${report.title}". Please assign a worker manually.`,
                    type: "manual_assignment_needed",
                });
            }
            continue;
        }

        // Atomic status check avoids double assignment if an admin assigns concurrently.
        const claimed = await sql`
            UPDATE reports
            SET status = 'assigned',
                assigned_worker_id = ${worker.id},
                assigned_at = NOW(),
                auto_assign_at = NULL,
                updated_at = NOW()
            WHERE id = ${report.id}
              AND status = 'pending'
              AND NOT EXISTS (
                  SELECT 1 FROM assignments a
                  WHERE a.report_id = ${report.id}
                    AND a.status IN ('assigned', 'in_progress')
              )
            RETURNING id
        `;

        if (claimed.length === 0) {
            continue;
        }

        await sql`
            INSERT INTO assignments (report_id, worker_id, status, assigned_by, assigned_at)
            VALUES (${report.id}, ${worker.id}, 'assigned', ${worker.id}, NOW())
        `;

        await createNotification(sql, {
            userId: worker.id,
            reportId: report.id,
            title: "New Report Assigned",
            message: `A new civic report has been auto-assigned to you: "${report.title}".`,
            type: "assignment",
        });

        await createNotification(sql, {
            userId: report.user_id,
            reportId: report.id,
            title: "Report Assigned",
            message: `Your report "${report.title}" has been assigned to ${worker.name}.`,
            type: "report_update",
        });
    }
}

export function startAutoAssignScheduler(sql) {
    let running = false;

    const run = async () => {
        if (running) return;
        running = true;
        try {
            await processDueAutoAssignments(sql);
        } catch (err) {
            console.error("[AUTO-ASSIGN ERROR]", err);
        } finally {
            running = false;
        }
    };

    const initialTimer = setTimeout(run, 3000);
    const interval = setInterval(run, 60 * 1000);

    return () => {
        clearTimeout(initialTimer);
        clearInterval(interval);
    };
}
