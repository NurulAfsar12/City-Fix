import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import multer from "multer";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { sql } from "../config/db.js";
import { publicUser, validationError } from "../utils/helpers.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const profileStorage = multer.diskStorage({
    destination: (_req, _file, cb) => {
        const dir = path.join(process.cwd(), "uploads", "profiles");
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
    },
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        cb(null, `${Date.now()}-${randomBytes(6).toString("hex")}${ext}`);
    },
});

const profileImageFilter = (_req, file, cb) => {
    const allowed = [".jpg", ".jpeg", ".png", ".gif", ".webp"];
    if (!allowed.includes(path.extname(file.originalname).toLowerCase())) {
        return cb(new Error("The profile image must be a file of type: jpg, jpeg, png, gif, webp."));
    }
    cb(null, true);
};

export const profileImageUpload = multer({
    storage: profileStorage,
    fileFilter: profileImageFilter,
    limits: { fileSize: 5 * 1024 * 1024 },
});

function signToken(user) {
    return jwt.sign(
        {
            sub: user.id,
            role: user.role,
            name: user.name,
        },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "30d" }
    );
}

export async function register(req, res) {
    const errors = [];
    const { name, email, phone, password, password_confirmation } = req.body ?? {};

    if (!name || typeof name !== "string" || !name.trim() || name.trim().length > 100) {
        errors.push("The name field is required and must not exceed 100 characters.");
    }

    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

    if (!cleanEmail || cleanEmail.length > 150 || !EMAIL_RE.test(cleanEmail)) {
        errors.push("A valid email address is required.");
    }

    const cleanPhone = typeof phone === "string" ? phone.trim() : "";

    if (!cleanPhone) {
        errors.push("The phone field is required.");
    } else if (cleanPhone.length > 20) {
        errors.push("The phone must not exceed 20 characters.");
    }

    if (!password || typeof password !== "string" || password.length < 8) {
        errors.push("The password must be at least 8 characters.");
    }

    if (password !== password_confirmation) {
        errors.push("The password confirmation does not match.");
    }

    if (errors.length > 0) {
        return validationError(res, errors);
    }

    let existing;
    try {
        existing = await sql`SELECT id, is_removed FROM users WHERE email = ${cleanEmail} LIMIT 1`;
    } catch (err) {
        if (err?.code === "42703") {
            existing = await sql`SELECT id FROM users WHERE email = ${cleanEmail} LIMIT 1`;
        } else throw err;
    }

    if (existing.length > 0) {
        if (existing[0].is_removed) {
            return res.status(403).json({
                success: false,
                message: "This email cannot be used to create an account.",
                errors: ["This email cannot be used to create an account."],
            });
        }
        return validationError(res, ["The email has already been taken."]);
    }

    const hashed = await bcrypt.hash(password, 12);

    const rows = await sql`
        INSERT INTO users (name, email, phone, password, role)
        VALUES (${name.trim()}, ${cleanEmail}, ${cleanPhone}, ${hashed}, 'citizen')
        RETURNING id, name, email, phone, role, profile_image, created_at, updated_at
    `;

    const user = rows[0];
    const token = signToken(user);

    return res.status(201).json({
        success: true,
        message: "Registration successful.",
        user: publicUser(user),
        token,
    });
}

export async function login(req, res) {
    const { email, password } = req.body ?? {};

    const errors = [];

    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";

    if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
        errors.push("A valid email address is required.");
    }

    if (!password || typeof password !== "string") {
        errors.push("The password field is required.");
    }

    if (errors.length > 0) {
        return validationError(res, errors);
    }

    let rows;
    try {
        rows = await sql`
            SELECT id, name, email, phone, secondary_phone, role, is_chief_admin, profile_image, password, is_removed, created_at, updated_at
            FROM users
            WHERE email = ${cleanEmail}
            LIMIT 1
        `;
    } catch (err) {
        if (err?.code === "42703") {
            rows = await sql`
                SELECT id, name, email, phone, role, profile_image, password, created_at, updated_at
                FROM users
                WHERE email = ${cleanEmail}
                LIMIT 1
            `;
        } else throw err;
    }

    const user = rows[0];

    if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(422).json({
            success: false,
            message: "The provided credentials are incorrect.",
            errors: ["The provided credentials are incorrect."],
        });
    }

    if (user.is_removed) {
        return res.status(403).json({
            success: false,
            message: "Your account has been removed. Contact administrator.",
            errors: ["Your account has been removed. Contact administrator."],
        });
    }

    delete user.password;
    const token = signToken(user);

    return res.json({
        success: true,
        message: "Login successful.",
        user: publicUser(user),
        token,
    });
}

export async function logout(req, res) {
    return res.json({
        success: true,
        message: "Logout successful.",
    });
}

export async function user(req, res) {
    return res.json({
        success: true,
        user: publicUser(req.user),
    });
}

export async function updateProfile(req, res) {
    const body = req.body ?? {};
    const errors = [];

    const hasName = "name" in body;
    const cleanName = typeof body.name === "string" ? body.name.trim() : "";
    if (hasName && (!cleanName || cleanName.length > 100)) {
        errors.push("The name field must not be empty and must not exceed 100 characters.");
    }

    const hasPhone = "phone" in body;
    const cleanPhone =
        typeof body.phone === "string" && body.phone.trim() ? body.phone.trim() : null;
    if (hasPhone && cleanPhone && cleanPhone.length > 20) {
        errors.push("The phone must not exceed 20 characters.");
    }

    const hasSecondaryPhone = "secondary_phone" in body;
    const cleanSecondaryPhone =
        typeof body.secondary_phone === "string" && body.secondary_phone.trim()
            ? body.secondary_phone.trim()
            : null;
    if (hasSecondaryPhone && cleanSecondaryPhone && cleanSecondaryPhone.length > 20) {
        errors.push("The second phone number must not exceed 20 characters.");
    }

    if (errors.length > 0) {
        return validationError(res, errors);
    }

    const nextName = hasName ? cleanName : req.user.name;
    const nextPhone = hasPhone ? cleanPhone : req.user.phone;
    const nextSecondaryPhone = hasSecondaryPhone
        ? cleanSecondaryPhone
        : req.user.secondary_phone ?? null;
    const nextProfileImage = req.file
        ? `/uploads/profiles/${req.file.filename}`
        : req.user.profile_image ?? null;

    const rows = await sql`
        UPDATE users
        SET name = ${nextName},
            phone = ${nextPhone},
            secondary_phone = ${nextSecondaryPhone},
            profile_image = ${nextProfileImage},
            updated_at = NOW()
        WHERE id = ${req.user.id}
        RETURNING id, name, email, phone, secondary_phone, role, is_chief_admin, profile_image, created_at, updated_at
    `;

    return res.json({
        success: true,
        message: "Profile updated successfully.",
        user: publicUser(rows[0]),
    });
}
