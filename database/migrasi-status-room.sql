CREATE SQL SECURITY INVOKER VIEW status_room AS
SELECT id_room, mode, kedaluwarsa_pada,
       CASE WHEN status = 'menunggu' AND kedaluwarsa_pada < UTC_TIMESTAMP(3)
            THEN 'kedaluwarsa' ELSE status END AS status
FROM room;
