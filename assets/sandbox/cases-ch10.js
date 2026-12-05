/*
 * 第 10 章：数据库。
 * 默认镜像 debian-tools 已装好 sqlite3，可直接建库、建表、查询。
 * 新增案例请写在 window.SANDBOX_CASES_CH10 数组里，id 用 c10- 前缀。
 * 约束：setup 幂等（重复执行得到同样的库）、不联网、秒级完成。
 */
(function () {
  "use strict";

  var writeFile = window.SANDBOX_HELPERS.writeFile;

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
    }
  ];
})();
