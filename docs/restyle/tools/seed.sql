-- Made-up data for the local screenshot DB only (never production).
-- Every name, phone number and e-mail below is invented.
-- Dates are relative to CURRENT_DATE so the dashboard's "last 7 days" chart has data.
-- Sign-in accounts (password for all: restyle-local-1, a throwaway local value):
--   admin@example.com (system_admin), manager.alt@example.com (admin, ALT), user.alv@example.com (user, ALV)

-- users (factories ALT/ALV come from database/multi_factory_migration.sql)
INSERT INTO users (username, full_name, email, password_hash, role, department, is_active, factory_id, position, phone_number)
VALUES
  ('admin', '김관리', 'admin@example.com', '$2b$10$PbMDbSivTR8K5Z6CrGeGAOARKamOQJz8I8xMqL4nKRKqvMMzxjuYO', 'system_admin', '통합 관리', true, NULL, '팀장', '010-0000-0001'),
  ('manager.alt', 'Nguyễn Văn An', 'manager.alt@example.com', '$2b$10$PbMDbSivTR8K5Z6CrGeGAOARKamOQJz8I8xMqL4nKRKqvMMzxjuYO', 'admin', '설비 관리', true, (SELECT factory_id FROM factories WHERE factory_code='ALT'), 'Trưởng ca', '090-000-0002'),
  ('user.alv', 'Trần Thị Bình', 'user.alv@example.com', '$2b$10$PbMDbSivTR8K5Z6CrGeGAOARKamOQJz8I8xMqL4nKRKqvMMzxjuYO', 'user', 'MT', true, (SELECT factory_id FROM factories WHERE factory_code='ALV'), NULL, '090-000-0003'),
  ('viewer.alt', '이열람', 'viewer.alt@example.com', '$2b$10$PbMDbSivTR8K5Z6CrGeGAOARKamOQJz8I8xMqL4nKRKqvMMzxjuYO', 'viewer', '자재 입출고 관리', true, (SELECT factory_id FROM factories WHERE factory_code='ALT'), NULL, NULL),
  ('lee.mt', '이정비', 'lee.mt@example.com', '$2b$10$PbMDbSivTR8K5Z6CrGeGAOARKamOQJz8I8xMqL4nKRKqvMMzxjuYO', 'user', 'MT', false, (SELECT factory_id FROM factories WHERE factory_code='ALT'), '기사', NULL),
  ('pham.qc', 'Phạm Minh Châu', 'pham.qc@example.com', '$2b$10$PbMDbSivTR8K5Z6CrGeGAOARKamOQJz8I8xMqL4nKRKqvMMzxjuYO', 'manager', '설비 관리', true, NULL, 'Kỹ sư', NULL);

-- suppliers: 8 per factory
INSERT INTO suppliers (supplier_code, supplier_name, contact_person, email, phone, address, country, status, factory_id)
SELECT f.factory_code || '-S' || lpad(i::text, 2, '0'),
       (ARRAY['한빛정밀','Công ty TNHH Cơ khí Minh Phát','Sungjin Tooling','Đại Việt Spindle Service','대성베어링','Hoà Bình Industrial Supply','Mirae Coolant','Tân Tiến Automation'])[i],
       (ARRAY['박영수','Lê Hoàng','Kim Jisoo','Võ Thanh','최민호','Đặng Lan','Jung Hana','Bùi Quang'])[i],
       'sales' || i || '@supplier' || i || '.example.com',
       '0' || (20 + i) || '-555-01' || lpad(i::text, 2, '0'),
       (ARRAY['경기도 안산시','KCN Yên Phong, Bắc Ninh','부산광역시 사상구','Hà Nội','경상남도 창원시','Hải Phòng','인천광역시','Đồng Nai'])[i],
       (ARRAY['Korea','Vietnam','Korea','Vietnam','Korea','Vietnam','Korea','Vietnam'])[i],
       (ARRAY['ACTIVE','ACTIVE','ACTIVE','NEW','ACTIVE','INACTIVE','ACTIVE','ACTIVE'])[i],
       f.factory_id
FROM factories f, generate_series(1, 8) AS i;

-- parts: 32, a few long names so the tables show how long words fit
INSERT INTO parts (part_code, part_name, vietnamese_name, korean_name, spec, unit, category, status, min_stock, description)
SELECT 'MT' || lpad(i::text, 3, '0'),
       (ARRAY['Spindle bearing','Coolant pump','Tool holder BT40','Collet ER32','Ball screw support bearing (long name for width check)','Proximity sensor','Servo motor cable','Way wiper','Hydraulic filter','Lubrication oil 20L','Air regulator','Timing belt','Limit switch','Chip conveyor chain','Drawbar spring','Insert CNMG120408'])[1 + (i - 1) % 16] || CASE WHEN i > 16 THEN ' B' ELSE '' END,
       (ARRAY['Vòng bi trục chính','Bơm dung dịch làm mát','Đầu kẹp dao BT40','Ống kẹp ER32','Vòng bi đỡ vít me bi','Cảm biến tiệm cận','Cáp động cơ servo','Gạt phoi băng trượt','Lọc thủy lực','Dầu bôi trơn 20L','Bộ điều áp khí','Dây đai răng','Công tắc hành trình','Xích băng tải phoi','Lò xo thanh kéo','Mảnh dao CNMG120408'])[1 + (i - 1) % 16],
       (ARRAY['스핀들 베어링','쿨런트 펌프','툴 홀더 BT40','콜렛 ER32','볼스크류 지지 베어링','근접 센서','서보 모터 케이블','와이퍼','유압 필터','윤활유 20L','에어 레귤레이터','타이밍 벨트','리밋 스위치','칩 컨베이어 체인','드로우바 스프링','인서트 CNMG120408'])[1 + (i - 1) % 16],
       (ARRAY['7014C','0.4kW','BT40-ER32','ER32-10','BK20','M12 NPN','5m','W600','10μm','ISO VG68','1/4"','HTD-8M','D4N','P38.1','Φ40','CNMG120408'])[1 + (i - 1) % 16],
       (ARRAY['EA','EA','EA','EA','EA','EA','EA','EA','EA','CAN','EA','EA','EA','M','EA','BOX'])[1 + (i - 1) % 16],
       (ARRAY['Spindle','Coolant','Tooling','Tooling','Bearing','Electrical','Electrical','Mechanical','Hydraulic','Consumable','Pneumatic','Mechanical','Electrical','Mechanical','Spindle','Tooling'])[1 + (i - 1) % 16],
       (ARRAY['ACTIVE','ACTIVE','NEW','ACTIVE','ACTIVE','INACTIVE','ACTIVE','DISCONTINUED'])[1 + (i - 1) % 8],
       5 + (i * 3) % 20,
       CASE WHEN i % 5 = 0 THEN '예비품 — 정기 교체 주기 6개월' ELSE NULL END
FROM generate_series(1, 32) AS i;

-- inventory: every part in both factories, about a quarter under the minimum
INSERT INTO inventory (part_id, factory_id, current_quantity, location, updated_by)
SELECT p.part_id, f.factory_id,
       CASE WHEN (row_number() OVER ()) % 4 = 0 THEN GREATEST(p.min_stock - 3, 0) ELSE p.min_stock + ((row_number() OVER ()) * 7) % 60 END,
       (ARRAY['A-01','A-02','B-01','B-03','C-02','main'])[1 + ((row_number() OVER ())::int % 6)],
       'seed'
FROM parts p CROSS JOIN factories f;

-- part prices for half of the parts (the other half falls back to the inbound price)
INSERT INTO part_prices (part_id, supplier_id, unit_price, currency, effective_from, is_current, factory_id, created_by)
SELECT p.part_id,
       (SELECT s.supplier_id FROM suppliers s WHERE s.factory_id = f.factory_id ORDER BY s.supplier_code LIMIT 1),
       (50000 + (substr(p.part_code, 3)::int * 37000) % 900000),
       '₫', CURRENT_DATE - 60, true, f.factory_id, 'seed'
FROM parts p CROSS JOIN factories f
WHERE substr(p.part_code, 3)::int % 2 = 0;

-- inbound: 40 per factory over the last 35 days, all three kinds
INSERT INTO inbound (inbound_date, part_id, supplier_id, quantity, unit_price, total_price, currency, notes, created_by, reference_number, factory_id, inbound_type, created_at)
SELECT d.dt, d.part_id, d.supplier_id, d.qty,
       CASE WHEN d.kind = 'warranty' THEN 0 ELSE d.price END,
       CASE WHEN d.kind = 'warranty' THEN 0 ELSE d.price * d.qty END,
       '₫', NULL, 'seed',
       'IN-' || d.factory_code || '-' || to_char(d.dt, 'YYYYMMDD') || '-' || lpad(d.i::text, 3, '0'),
       d.factory_id, d.kind, d.dt + time '09:00' + (d.i || ' minutes')::interval
FROM (
  SELECT i, f.factory_id, f.factory_code,
         CURRENT_DATE - ((i * 7) % 35) AS dt,
         (SELECT part_id FROM parts ORDER BY part_code OFFSET (i * 5) % 32 LIMIT 1) AS part_id,
         (SELECT supplier_id FROM suppliers s WHERE s.factory_id = f.factory_id ORDER BY supplier_code OFFSET i % 8 LIMIT 1) AS supplier_id,
         1 + (i * 3) % 24 AS qty,
         (30000 + (i * 41000) % 700000)::numeric AS price,
         CASE WHEN i % 7 = 0 THEN 'warranty' WHEN i % 5 = 0 THEN 'paid_repair' ELSE 'purchase' END AS kind
  FROM generate_series(1, 40) AS i, factories f
) d;

-- outbound: 80 per factory over the last 35 days
INSERT INTO outbound (outbound_date, part_id, quantity, requester, department, reason, equipment, notes, created_by, reference_number, factory_id, created_at)
SELECT d.dt, d.part_id, d.qty, d.requester, d.dept::department_type, d.reason, d.equipment, NULL, 'seed',
       'OUT-' || d.factory_code || '-' || to_char(d.dt, 'YYYYMMDD') || '-' || lpad(d.i::text, 3, '0'),
       d.factory_id, d.dt + time '13:00' + (d.i || ' minutes')::interval
FROM (
  SELECT i, f.factory_id, f.factory_code,
         CURRENT_DATE - ((i * 3) % 35) AS dt,
         (SELECT part_id FROM parts ORDER BY part_code OFFSET (i * 7) % 32 LIMIT 1) AS part_id,
         1 + (i * 5) % 9 AS qty,
         (ARRAY['박정비','Nguyễn Thành','김설비','Lê Thị Hoa','최기사','Phạm Đức'])[1 + i % 6] AS requester,
         (ARRAY['통합 관리','설비 관리','자재 입출고 관리','MT'])[1 + i % 4] AS dept,
         (ARRAY['정기 교체','고장 수리','예방 보전','Thay thế định kỳ','Sửa chữa hỏng hóc'])[1 + i % 5] AS reason,
         'CNC-' || lpad((1 + (i * 11) % 24)::text, 2, '0') AS equipment
  FROM generate_series(1, 80) AS i, factories f
) d;
