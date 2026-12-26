-- CreateTable
CREATE TABLE "TabooSeenCard" (
    "userId" INTEGER NOT NULL,
    "cardId" INTEGER NOT NULL,
    "seenAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TabooSeenCard_pkey" PRIMARY KEY ("userId","cardId")
);

-- AddForeignKey
ALTER TABLE "TabooSeenCard" ADD CONSTRAINT "TabooSeenCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Start from the games still stored in the rooms, so the cards of the last
-- matches already count as seen.
INSERT INTO "TabooSeenCard" ("userId", "cardId", "seenAt")
SELECT player."userId", (result->>'cardId')::int, MAX(room."updatedAt")
FROM "TabooRoom" room
JOIN "TabooRoomPlayer" player ON player."roomId" = room."id"
CROSS JOIN LATERAL jsonb_array_elements(room."gameState"->'history') AS turn
CROSS JOIN LATERAL jsonb_array_elements(turn->'results') AS result
GROUP BY 1, 2;
