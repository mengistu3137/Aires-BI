import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "aires-bi-enterprise-super-secret-key-2026";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

export const signToken = (payload) => {
    return jwt.sign(payload, JWT_SECRET, {
        expiresIn: JWT_EXPIRES_IN,
    });
};

export const verifyToken = (token) => {
    return jwt.verify(token, JWT_SECRET);
};

// Tokens issued before a password reset are no longer accepted.
export const issuedBeforePasswordReset = (decoded, passwordResetAt) => {
    if (!passwordResetAt) return false;
    const resetAtSeconds = Math.floor(new Date(passwordResetAt).getTime() / 1000);
    return !decoded?.iat || decoded.iat < resetAtSeconds;
};
