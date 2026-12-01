// Shared helpers for the in-app notification lifecycle:
//   citizen reports -> admins -> assigned worker -> citizen + admins on completion

export async function createNotification(
    sql,
    { userId, reportId = null, title, message, type = "general" }
) {
    if (!userId) return null;

    const rows = await sql`
        INSERT INTO notifications (user_id, report_id, title, message, type, is_read)
        VALUES (${userId}, ${reportId}, ${title}, ${message}, ${type}, false)
        RETURNING id
    `;

    return rows[0]?.id ?? null;
}

export async function notifyAdmins(
    sql,
    { reportId = null, title, message, type = "general", excludeUserId = null }
) {
    const admins = await sql`
        SELECT id FROM users
        WHERE role = 'admin' AND is_removed = false
    `;

    let notified = 0;
    for (const admin of admins) {
        if (admin.id === excludeUserId) continue;

        await createNotification(sql, {
            userId: admin.id,
            reportId,
            title,
            message,
            type,
        });
        notified += 1;
    }

    return notified;
}
