/*
 * 第 11 章：DuckDB。
 * 默认镜像已带 DuckDB CLI（v2.0.1）与 Python duckdb 模块（无 pandas），
 * 可直接在沙箱里跑 SQL、查询 CSV/Parquet。
 * 新增案例请写在 window.SANDBOX_CASES_CH11 数组里，id 用 c11- 前缀。
 * 约束：setup 幂等、不联网、秒级完成；失败要能看见。
 */
(function () {
  "use strict";

  var writeFile = window.SANDBOX_HELPERS.writeFile;

  var SAMPLES_CSV = [
    "sample_id,composition,yield_MPa,hardness_GPa,test_date",
    "S001,Ni-Fe 合金,412.5,1.82,2024-03-12",
    "S002,Ti-Al 合金,786.0,3.45,2024-03-15",
    "S003,Cu-Zn 合金,308.4,1.25,2024-03-18",
    "S004,Al-Si 合金,246.8,0.95,2024-03-22",
    "S005,Ni-Fe 合金,398.7,1.76,2024-03-26",
    "S006,Ti-Al 合金,802.3,3.58,2024-03-29",
    "S007,Cu-Zn 合金,315.2,1.31,2024-04-02",
    "S008,Al-Si 合金,252.1,1.01,2024-04-05",
    "S009,Ni-Fe 合金,421.0,1.88,2024-04-09",
    "S010,Ti-Al 合金,794.5,3.51,2024-04-12",
    "S011,Cu-Zn 合金,301.6,1.22,2024-04-16",
    "S012,Al-Si 合金,239.4,0.92,2024-04-19"
  ];

  var DUCKDB_SETUP = [
    'cd "$HOME"',
    "mkdir -p sandbox-lab/duckdb",
    "cd sandbox-lab/duckdb",
    "rm -f samples.csv result.parquet",
    writeFile("samples.csv", SAMPLES_CSV),
    "ls -l samples.csv"
  ];

  window.SANDBOX_CASES_CH11 = [
    {
      id: "c11-cli",
      title: "第十一章：DuckDB CLI 第一个查询（samples.csv 已备好）",
      setup: DUCKDB_SETUP
    },
    {
      id: "c11-csv",
      title: "第十一章：直接用 SQL 查询 CSV 并写成 Parquet",
      setup: DUCKDB_SETUP
    },
    {
      id: "c11-python",
      title: "第十一章：在 Python 里用 duckdb 模块查询 samples.csv",
      setup: DUCKDB_SETUP
    }
  ];
})();
