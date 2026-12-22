-- Class types become languages. Postgres can't drop enum values, so swap the
-- type; every pre-existing class and pupil request is converted to ANGLAIS
-- (a teacher can change a class's language afterwards).
CREATE TYPE "ClassType_new" AS ENUM ('ITALIEN', 'ALLEMAND', 'ANGLAIS');
ALTER TABLE "PupilProfile" ALTER COLUMN "requestedType" TYPE "ClassType_new" USING ('ANGLAIS'::"ClassType_new");
ALTER TABLE "Class" ALTER COLUMN "type" TYPE "ClassType_new" USING ('ANGLAIS'::"ClassType_new");
DROP TYPE "ClassType";
ALTER TYPE "ClassType_new" RENAME TO "ClassType";

-- Optional parent accounts (existing teachers keep them on)
ALTER TABLE "TeacherProfile" ADD COLUMN "parentAccountsEnabled" BOOLEAN NOT NULL DEFAULT true;

-- Communication hub
CREATE TYPE "AttachmentKind" AS ENUM ('IMAGE', 'FILE', 'AUDIO');
ALTER TYPE "NotificationType" ADD VALUE 'NEW_MESSAGE';
ALTER TYPE "NotificationType" ADD VALUE 'NEW_COMMENT';
ALTER TYPE "NotificationType" ADD VALUE 'EXAM_GRADED';

ALTER TABLE "Post" ADD COLUMN "pinnedAt" TIMESTAMP(3),
ADD COLUMN "commentsClosed" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "PostRead" (
    "postId" TEXT NOT NULL,
    "pupilId" TEXT NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PostRead_pkey" PRIMARY KEY ("postId","pupilId")
);

CREATE TABLE "PostComment" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "content" TEXT,
    "attachmentUrl" TEXT,
    "attachmentName" TEXT,
    "attachmentKind" "AttachmentKind",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PostComment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "pupilId" TEXT NOT NULL,
    "fromTeacher" BOOLEAN NOT NULL,
    "content" TEXT,
    "attachmentUrl" TEXT,
    "attachmentName" TEXT,
    "attachmentKind" "AttachmentKind",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "readAt" TIMESTAMP(3),

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Notification" ADD COLUMN "pupilId" TEXT;

CREATE INDEX "PostRead_pupilId_idx" ON "PostRead"("pupilId");
CREATE INDEX "PostComment_postId_createdAt_idx" ON "PostComment"("postId", "createdAt");
CREATE INDEX "Message_teacherId_pupilId_createdAt_idx" ON "Message"("teacherId", "pupilId", "createdAt");
CREATE INDEX "Message_pupilId_fromTeacher_readAt_idx" ON "Message"("pupilId", "fromTeacher", "readAt");
CREATE INDEX "Notification_pupilId_read_idx" ON "Notification"("pupilId", "read");
CREATE UNIQUE INDEX "Notification_pupilId_dedupeKey_key" ON "Notification"("pupilId", "dedupeKey");

ALTER TABLE "PostRead" ADD CONSTRAINT "PostRead_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PostRead" ADD CONSTRAINT "PostRead_pupilId_fkey" FOREIGN KEY ("pupilId") REFERENCES "PupilProfile"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PostComment" ADD CONSTRAINT "PostComment_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PostComment" ADD CONSTRAINT "PostComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Message" ADD CONSTRAINT "Message_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "TeacherProfile"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Message" ADD CONSTRAINT "Message_pupilId_fkey" FOREIGN KEY ("pupilId") REFERENCES "PupilProfile"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_pupilId_fkey" FOREIGN KEY ("pupilId") REFERENCES "PupilProfile"("userId") ON DELETE CASCADE ON UPDATE CASCADE;
