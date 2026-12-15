/*
 * 第 10 章：数据库。
 * 默认镜像 debian-tools 已装好 sqlite3，可直接建库、建表、查询。
 * 新增案例请写在 window.SANDBOX_CASES_CH10 数组里，id 用 c10- 前缀。
 * 约束：setup 幂等（重复执行得到同样的库）、不联网、秒级完成。
 */
(function () {
  "use strict";

  var writeFile = window.SANDBOX_HELPERS.writeFile;

  var MATERIALS_SCHEMA_SQL = [
    "CREATE TABLE samples (",
    "  sample_id INTEGER PRIMARY KEY AUTOINCREMENT,",
    "  name TEXT NOT NULL,",
    "  composition_type TEXT,",
    "  synthesis_date TEXT,",
    "  researcher TEXT,",
    "  yield_strength REAL,",
    "  elongation REAL",
    ");",
    "CREATE TABLE measurements (",
    "  measurement_id INTEGER PRIMARY KEY AUTOINCREMENT,",
    "  sample_id INTEGER,",
    "  test_date TEXT,",
    "  hardness REAL,",
    "  FOREIGN KEY (sample_id) REFERENCES samples(sample_id)",
    ");"
  ];

  var MATERIALS_SAMPLE_SQL = [
    "INSERT INTO samples (name, composition_type, synthesis_date, researcher, yield_strength, elongation) VALUES ('S001', 'Ni-Fe 合金', '2024-03-12', '王磊', 410.5, 18.2);",
    "INSERT INTO samples (name, composition_type, synthesis_date, researcher, yield_strength, elongation) VALUES ('S002', 'Ti-Al 合金', '2024-03-15', '李芳', 780.0, 9.5);",
    "INSERT INTO samples (name, composition_type, synthesis_date, researcher, yield_strength, elongation) VALUES ('S003', 'Ni-Fe 合金', '2024-04-02', '王磊', 395.2, 20.1);",
    "INSERT INTO samples (name, composition_type, synthesis_date, researcher, yield_strength, elongation) VALUES ('S004', 'Ti-Al 合金', '2024-04-18', '张敏', 805.6, 8.7);",
    "INSERT INTO samples (name, composition_type, synthesis_date, researcher, yield_strength, elongation) VALUES ('S005', 'Cu-Zn 合金', '2024-05-06', '李芳', 310.4, 28.5);",
    "INSERT INTO samples (name, composition_type, synthesis_date, researcher, yield_strength, elongation) VALUES ('S006', 'Al-Si 合金', '2024-05-20', '陈静', 245.8, 12.4);",
    "INSERT INTO samples (name, composition_type, synthesis_date, researcher, yield_strength, elongation) VALUES ('S007', 'Ni-Fe 合金', '2024-06-03', '王磊', 422.0, 17.6);",
    "INSERT INTO samples (name, composition_type, synthesis_date, researcher, yield_strength, elongation) VALUES ('S008', 'Cu-Zn 合金', '2024-06-14', '张敏', 298.7, 30.2);",
    "INSERT INTO samples (name, composition_type, synthesis_date, researcher, yield_strength, elongation) VALUES ('S009', 'Ni-Fe 合金', '2024-06-25', '陈静', 405.3, 19.4);",
    "INSERT INTO samples (name, composition_type, synthesis_date, researcher, yield_strength, elongation) VALUES ('S010', 'Ti-Al 合金', '2024-07-08', '李芳', 792.1, 9.1);",
    "INSERT INTO samples (name, composition_type, synthesis_date, researcher, yield_strength, elongation) VALUES ('TMP-S011', 'Ni-Fe 合金', '2024-07-15', '待复核', NULL, NULL);",
    "INSERT INTO samples (name, composition_type, synthesis_date, researcher, yield_strength, elongation) VALUES ('TMP-S012', 'Ti-Al 合金', '2024-07-16', '待复核', NULL, NULL);"
  ];

  var MATERIALS_MEASUREMENT_SQL = [
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (1, '2024-03-20', 280.5);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (1, '2024-03-21', 285.0);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (1, '2024-03-22', 282.3);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (2, '2024-03-25', 330.2);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (2, '2024-03-26', 335.8);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (3, '2024-04-08', 275.4);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (3, '2024-04-09', 279.1);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (4, '2024-04-22', 340.5);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (4, '2024-04-23', 338.2);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (4, '2024-04-24', 342.0);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (5, '2024-05-10', 160.3);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (5, '2024-05-11', 165.7);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (6, '2024-05-24', 120.4);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (7, '2024-06-07', 290.2);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (7, '2024-06-08', 295.6);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (8, '2024-06-18', 155.8);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (9, '2024-06-28', 288.7);",
    "INSERT INTO measurements (sample_id, test_date, hardness) VALUES (9, '2024-06-29', 291.4);"
  ];

  var MATERIALS_SETUP = [
    'cd "$HOME"',
    "mkdir -p sandbox-lab/db",
    "cd sandbox-lab/db",
    "rm -f *.db materials-*.sql",
    writeFile("materials-schema.sql", MATERIALS_SCHEMA_SQL),
    writeFile("materials-samples.sql", MATERIALS_SAMPLE_SQL),
    writeFile("materials-measurements.sql", MATERIALS_MEASUREMENT_SQL),
    "sqlite3 materials.db < materials-schema.sql",
    "sqlite3 materials.db < materials-samples.sql",
    "sqlite3 materials.db < materials-measurements.sql"
  ];

  window.SANDBOX_CASES_CH10 = [
    {
      id: "c10-sqlite",
      title: "第十章：lab.db 已建好，五条样品记录在 samples 表里",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab/db",
        "cd sandbox-lab/db",
        "rm -f lab.db samples.sql",
        writeFile("samples.sql", [
          "CREATE TABLE samples (",
          "  sample_id INTEGER PRIMARY KEY AUTOINCREMENT,",
          "  name TEXT NOT NULL,",
          "  composition_type TEXT,",
          "  synthesis_date TEXT,",
          "  researcher TEXT",
          ");",
          "INSERT INTO samples (name, composition_type, synthesis_date, researcher)",
          "  VALUES ('S001', 'Ni-Fe 合金', '2024-03-12', '王磊');",
          "INSERT INTO samples (name, composition_type, synthesis_date, researcher)",
          "  VALUES ('S002', 'Ti-Al 合金', '2024-03-15', '李芳');",
          "INSERT INTO samples (name, composition_type, synthesis_date, researcher)",
          "  VALUES ('S003', 'Ni-Fe 合金', '2024-04-02', '王磊');",
          "INSERT INTO samples (name, composition_type, synthesis_date, researcher)",
          "  VALUES ('S004', 'Ti-Al 合金', '2024-04-18', '张敏');",
          "INSERT INTO samples (name, composition_type, synthesis_date, researcher)",
          "  VALUES ('S005', 'Cu-Zn 合金', '2024-05-06', '李芳');"
        ]),
        "sqlite3 lab.db < samples.sql",
        "sqlite3 lab.db '.tables'"
      ]
    },
    {
      id: "c10-select",
      title: "第十章：materials.db 样品库，自己用 SELECT 筛选与排序",
      setup: MATERIALS_SETUP
    },
    {
      id: "c10-aggregate",
      title: "第十章：materials.db 样品库，自己算分组聚合统计",
      setup: MATERIALS_SETUP
    },
    {
      id: "c10-join",
      title: "第十章：materials.db 样品库，自己用 JOIN 关联测量记录",
      setup: MATERIALS_SETUP
    },
    {
      id: "c10-modify",
      title: "第十章：materials.db 样品库，自己练习带 WHERE 的改与删",
      setup: MATERIALS_SETUP
    }
  ];
})();
