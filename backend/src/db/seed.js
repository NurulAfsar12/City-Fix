import "dotenv/config";
import bcrypt from "bcryptjs";
import { sql } from "../config/db.js";

const areas = [
    { name: "Dhaka North City Corporation", slug: "dhaka-north-city-corporation" },
    { name: "Dhaka South City Corporation", slug: "dhaka-south-city-corporation" },
];

const categoryWorkers = [
    {
        name: "Road Worker",
        email: "road.worker@cityfix.test",
        phone: null,
        slug: "road-potholes",
        areas: ["dhaka-north-city-corporation", "dhaka-south-city-corporation"],
    },
    {
        name: "Garbage Worker",
        email: "garbage.worker@cityfix.test",
        phone: null,
        slug: "garbage-waste",
        areas: ["dhaka-north-city-corporation"],
    },
    {
        name: "Water Supply Worker",
        email: "water.worker@cityfix.test",
        phone: null,
        slug: "water-supply",
        areas: ["dhaka-south-city-corporation"],
    },
    {
        name: "Electricity Worker",
        email: "electricity.worker@cityfix.test",
        phone: null,
        slug: "electricity",
        areas: ["dhaka-north-city-corporation"],
    },
    {
        name: "Drainage Worker",
        email: "drainage.worker@cityfix.test",
        phone: null,
        slug: "drainage",
        areas: ["dhaka-south-city-corporation"],
    },
    {
        name: "Street Light Worker",
        email: "streetlights.worker@cityfix.test",
        phone: null,
        slug: "street-lights",
        areas: ["dhaka-north-city-corporation"],
    },
    {
        name: "Public Safety Worker",
        email: "safety.worker@cityfix.test",
        phone: null,
        slug: "public-safety",
        areas: ["dhaka-south-city-corporation"],
    },
    {
        name: "General Issues Worker",
        email: "other.worker@cityfix.test",
        phone: null,
        slug: "other-issues",
        areas: ["dhaka-north-city-corporation", "dhaka-south-city-corporation"],
    },
];

const categories = [
    {
        name: "Road & Potholes",
        slug: "road-potholes",
        description: "Report damaged roads, potholes, broken streets and related issues.",
        icon: "road",
    },
    {
        name: "Garbage & Waste",
        slug: "garbage-waste",
        description: "Report garbage accumulation, waste disposal and cleanliness issues.",
        icon: "trash",
    },
    {
        name: "Water Supply",
        slug: "water-supply",
        description: "Report water supply interruptions, leakage and related problems.",
        icon: "water",
    },
    {
        name: "Electricity",
        slug: "electricity",
        description: "Report power outages, damaged electrical infrastructure and related issues.",
        icon: "bolt",
    },
    {
        name: "Drainage",
        slug: "drainage",
        description: "Report blocked drains, waterlogging and drainage problems.",
        icon: "drain",
    },
    {
        name: "Street Lights",
        slug: "street-lights",
        description: "Report broken or non-functional street lights.",
        icon: "lightbulb",
    },
    {
        name: "Public Safety",
        slug: "public-safety",
        description: "Report civic issues that may affect public safety.",
        icon: "shield",
    },
    {
        name: "Other Issues",
        slug: "other-issues",
        description: "Report other civic problems not covered by the listed categories.",
        icon: "other",
    },
];

async function upsertUser(name, email, phone, password, role) {
    const hashed = await bcrypt.hash(password, 12);

    const rows = await sql`
        INSERT INTO users (name, email, phone, password, role)
        VALUES (${name}, ${email}, ${phone}, ${hashed}, ${role})
        ON CONFLICT (email) DO UPDATE
            SET name = EXCLUDED.name,
                phone = EXCLUDED.phone,
                password = EXCLUDED.password,
                role = EXCLUDED.role,
                updated_at = NOW()
        RETURNING id, name, email, role
    `;

    return rows[0];
}

async function linkWorkerCategory(workerId, slug) {
    const categoryRows = await sql`SELECT id FROM categories WHERE slug = ${slug} LIMIT 1`;
    const category = categoryRows[0];

    if (!category) {
        throw new Error(`Category with slug '${slug}' not found while linking worker.`);
    }

    await sql`
        INSERT INTO worker_categories (worker_id, category_id)
        VALUES (${workerId}, ${category.id})
        ON CONFLICT (worker_id, category_id) DO NOTHING
    `;
}

async function linkWorkerArea(workerId, slug) {
    const areaRows = await sql`SELECT id FROM areas WHERE slug = ${slug} LIMIT 1`;
    const area = areaRows[0];
    if (!area) throw new Error(`Area with slug '${slug}' not found while linking worker.`);
    await sql`
        INSERT INTO worker_areas (worker_id, area_id)
        VALUES (${workerId}, ${area.id})
        ON CONFLICT (worker_id, area_id) DO NOTHING
    `;
}

async function linkWorkerThana(workerId, cityCorporation, thana) {
    await sql`
        INSERT INTO worker_thanas (worker_id, city_corporation, thana)
        VALUES (${workerId}, ${cityCorporation}, ${thana})
        ON CONFLICT (worker_id, city_corporation, thana) DO NOTHING
    `;
}

console.log("Seeding areas...");
for (const area of areas) {
    await sql`
        INSERT INTO areas (name, slug, is_active)
        VALUES (${area.name}, ${area.slug}, true)
        ON CONFLICT (slug) DO UPDATE
            SET name = EXCLUDED.name,
                is_active = true,
                updated_at = NOW()
    `;
}
await sql`
    UPDATE areas
    SET is_active = false, updated_at = NOW()
    WHERE slug NOT IN ('dhaka-north-city-corporation', 'dhaka-south-city-corporation')
`;
console.log(`  -> ${areas.length} Dhaka city corporation areas ready.`);

console.log("Seeding categories...");
for (const category of categories) {
    await sql`
        INSERT INTO categories (name, slug, description, icon, is_active)
        VALUES (${category.name}, ${category.slug}, ${category.description}, ${category.icon}, true)
        ON CONFLICT (slug) DO UPDATE
            SET name = EXCLUDED.name,
                description = EXCLUDED.description,
                icon = EXCLUDED.icon,
                is_active = true,
                updated_at = NOW()
    `;
}
console.log(`  -> ${categories.length} categories ready.`);

console.log("Seeding demo users...");
await upsertUser("CityFix Admin", "admin@cityfix.test", null, "admin123", "admin");
const demoWorker = await upsertUser("Demo Worker", "worker@cityfix.test", null, "worker123", "worker");
await upsertUser("Demo Citizen", "citizen@cityfix.test", null, "citizen123", "citizen");
console.log("  -> admin@cityfix.test / admin123 (admin)");
console.log("  -> worker@cityfix.test / worker123 (worker)");
console.log("  -> citizen@cityfix.test / citizen123 (citizen)");

console.log("Seeding one worker per category...");

for (const worker of categoryWorkers) {
    const inserted = await upsertUser(worker.name, worker.email, worker.phone, "worker123", "worker");
    await linkWorkerCategory(inserted.id, worker.slug);

    for (const areaSlug of worker.areas) {
        await linkWorkerArea(inserted.id, areaSlug);
    }

    // Assign a few thanas per worker as demo (city-corp based)
    const dnccThanas = ["Mirpur", "Uttara West", "Gulshan"];
    const dsccThanas = ["Dhanmondi", "Motijheel", "Jatrabari"];
    for (const areaSlug of worker.areas) {
        const corpName = areaSlug === "dhaka-north-city-corporation" ? "Dhaka North City Corporation" : "Dhaka South City Corporation";
        const picks = corpName.includes("North") ? dnccThanas : dsccThanas;
        for (const thana of picks) await linkWorkerThana(inserted.id, corpName, thana);
    }
}

// Keep the general Demo Worker as a fallback only, not a category/area specialist.
await sql`DELETE FROM worker_categories WHERE worker_id = ${demoWorker.id}`;
await sql`DELETE FROM worker_areas WHERE worker_id = ${demoWorker.id}`;
console.log(`  -> ${categoryWorkers.length} category workers ready.`);
console.log("  -> Demo Worker kept as a general fallback (no categories or areas).");

console.log("Seed complete.");
process.exit(0);
