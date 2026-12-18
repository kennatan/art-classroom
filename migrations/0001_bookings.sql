-- 預約試上的資料表。之後要改結構，新增 0002_xxx.sql，不要改這個檔案；部署時會自動套用。
CREATE TABLE bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,              -- ISO 8601，UTC
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  age INTEGER NOT NULL,
  course TEXT NOT NULL DEFAULT '',
  time TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  contacted INTEGER NOT NULL DEFAULT 0   -- 0 未聯絡、1 已聯絡
);
CREATE INDEX bookings_created_at ON bookings (created_at);
