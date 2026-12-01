async function createNotification(sql, userId, title, message, type, reportId = null) {
    await sql`
        INSERT INTO notifications (user_id, report_id, title, message, type, is_read)
        VALUES (${userId}, ${reportId}, ${title}, ${message}, ${type}, false)
    `;
}

async function findWorkerForCategory(sql, categoryId, cityCorporation = null, thana = null) {
    // 1. Best match: category + thana
    if (cityCorporation && thana) {
        const rows = await sql`
            SELECT
                u.id, u.name, u.email,
                (SELECT COUNT(*)::int FROM assignments a WHERE a.worker_id = u.id AND a.status IN ('assigned', 'in_progress')) AS active_count,
                (SELECT COUNT(*)::int FROM worker_categories wc2 WHERE wc2.worker_id = u.id) AS category_count
            FROM worker_categories wc
            JOIN worker_thanas wt ON wt.worker_id = wc.worker_id
            JOIN users u ON u.id = wc.worker_id AND u.role = 'worker' AND u.is_removed = false
            WHERE wc.category_id = ${categoryId}
              AND wt.city_corporation = ${cityCorporation}
              AND wt.thana = ${thana}
            ORDER BY active_count ASC, category_count ASC, u.id ASC
            LIMIT 1
        `;
        if (rows[0]) return rows[0];
    }

    // 2. Category match only
    const rows = await sql`
        SELECT
            u.id, u.name, u.email,
            (SELECT COUNT(*)::int FROM assignments a WHERE a.worker_id = u.id AND a.status IN ('assigned', 'in_progress')) AS active_count,
            (SELECT COUNT(*)::int FROM worker_categories wc2 WHERE wc2.worker_id = u.id) AS category_count
        FROM worker_categories wc
        JOIN users u ON u.id = wc.worker_id AND u.role = 'worker' AND u.is_removed = false
        WHERE wc.category_id = ${categoryId}
        ORDER BY active_count ASC, category_count ASC, u.id ASC
        LIMIT 1
    `;
    return rows[0] ?? null;
}

async function findAnyWorker(sql) {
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
            ) AS active_count
        FROM users u
        WHERE u.role = 'worker' AND u.is_removed = false
        ORDER BY active_count ASC, u.id ASC
        LIMIT 1
    `;

    return rows[0] ?? null;
}

export async function autoAssignReport(sql, { reportId, categoryId, title, citizenUserId, cityCorporation = null, thana = null }) {
    const worker = (await findWorkerForCategory(sql, categoryId, cityCorporation, thana)) ?? (await findAnyWorker(sql));

    if (!worker) {
        return null;
    }

    const activeConflict = await sql`
        SELECT id FROM assignments
        WHERE report_id = ${reportId}
          AND status IN ('assigned', 'in_progress')
        LIMIT 1
    `;

    if (activeConflict.length > 0) {
        return null;
    }

    const inserted = await sql`
        INSERT INTO assignments (report_id, worker_id, status, assigned_by, assigned_at)
        VALUES (${reportId}, ${worker.id}, 'assigned', ${worker.id}, NOW())
        RETURNING id
    `;

    await sql`
        UPDATE reports
        SET status = 'assigned', updated_at = NOW()
        WHERE id = ${reportId}
    `;

    await createNotification(
        sql,
        worker.id,
        "New Report Assigned",
        "A new civic report has been assigned to you: " + title,
        "assignment",
        reportId
    );

    await createNotification(
        sql,
        citizenUserId,
        "Report Assigned",
        'Your report "' + title + '" has been assigned to a field worker.',
        "report_update",
        reportId
    );

    return inserted[0].id;
}

export async function notifyAreaWorkers(sql, { reportId, areaId, categoryId, title }) {
    const [areaRows, categoryRows] = await Promise.all([
        sql`SELECT name FROM areas WHERE id = ${areaId} LIMIT 1`,
        sql`SELECT name FROM categories WHERE id = ${categoryId} LIMIT 1`,
    ]);

    const areaName = areaRows[0]?.name ?? "your area";
    const categoryName = categoryRows[0]?.name ?? "civic";

    const [exact, category, area] = await Promise.all([
        sql`
            SELECT DISTINCT u.id
            FROM worker_areas wa
            JOIN worker_categories wc ON wc.worker_id = wa.worker_id
            JOIN users u ON u.id = wa.worker_id AND u.role = 'worker' AND u.is_removed = false
            WHERE wa.area_id = ${areaId} AND wc.category_id = ${categoryId}
        `,
        sql`
            SELECT DISTINCT u.id
            FROM worker_categories wc
            JOIN users u ON u.id = wc.worker_id AND u.role = 'worker' AND u.is_removed = false
            WHERE wc.category_id = ${categoryId}
        `,
        sql`
            SELECT DISTINCT u.id
            FROM worker_areas wa
            JOIN users u ON u.id = wa.worker_id AND u.role = 'worker' AND u.is_removed = false
            WHERE wa.area_id = ${areaId}
        `,
    ]);

    let matches = exact.length > 0 ? exact : category.length > 0 ? category : area;

    if (matches.length === 0) {
        matches = await sql`SELECT id FROM users WHERE role = 'worker' AND is_removed = false`;
    }

    const recipientIds = [...new Set(matches.map((row) => row.id))];

    for (const workerId of recipientIds) {
        await createNotification(
            sql,
            workerId,
            "New Report in Your Area",
            `A new ${categoryName} report was submitted in ${areaName}: ${title}`,
            "area_report",
            reportId
        );
    }

    return recipientIds.length;
}
