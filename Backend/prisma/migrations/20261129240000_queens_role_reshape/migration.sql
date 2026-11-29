-- Replace General Manager / Queens Analyst / Price Analyst with Price Controller and Sourcing.
CREATE TYPE "Role_new" AS ENUM (
  'SUPER_ADMIN',
  'ADMIN',
  'AIRES_ANALYST',
  'FIELD_AUDITOR',
  'MANAGER',
  'QUEENS_MARKETING',
  'QUEENS_PURCHASING',
  'QUEENS_PRICE_CONTROLLER',
  'QUEENS_SOURCING'
);

ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;

ALTER TABLE "User"
  ALTER COLUMN "role" TYPE "Role_new"
  USING (
    CASE "role"::text
      WHEN 'QUEENS_GM' THEN 'MANAGER'::"Role_new"
      WHEN 'QUEENS_ANALYST' THEN 'QUEENS_PRICE_CONTROLLER'::"Role_new"
      WHEN 'QUEENS_PRICE_ANALYST' THEN 'QUEENS_PRICE_CONTROLLER'::"Role_new"
      ELSE "role"::text::"Role_new"
    END
  );

DROP TYPE "Role";
ALTER TYPE "Role_new" RENAME TO "Role";

ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'FIELD_AUDITOR'::"Role";
