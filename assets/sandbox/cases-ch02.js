/*
 * 第 2 章：Shell 与命令行。
 * 新增案例请写在 window.SANDBOX_CASES_CH02 数组里，id 用 c2- 前缀。
 * 可用工具函数见 cases.js 顶部说明；setup 必须幂等、不联网、秒级完成。
 */
(function () {
  "use strict";

  var writeFile = window.SANDBOX_HELPERS.writeFile;

  function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function pad3(n) {
    return (n < 10 ? "00" : n < 100 ? "0" : "") + n;
  }

  function accessLogLines() {
    var paths = [
      "/index.html",
      "/api/v1/datasets",
      "/api/v1/jobs/42",
      "/api/v1/jobs/42/metrics",
      "/static/app.js",
      "/healthz"
    ];
    var lines = [];
    for (var i = 1; i <= 200; i += 1) {
      var status = 200;
      if (i % 17 === 0) status = 500;
      else if (i % 11 === 0) status = 404;
      var line =
        "10.12.3." + ((i % 50) + 1) +
        " - - [08/Jul/2026:10:" + pad2(Math.floor(i / 60)) + ":" + pad2(i % 60) + "] " +
        '"GET ' + paths[i % paths.length] + ' HTTP/1.1" ' +
        status + " " + (512 + i * 13);
      if (i % 17 === 0) line += " ERROR upstream timeout";
      lines.push(line);
    }
    return lines;
  }

  function resultLogs() {
    var logs = [];
    for (var i = 1; i <= 10; i += 1) {
      var accuracy = (0.9 + i / 1000).toFixed(4);
      logs.push({
        path: "result_" + pad3(i) + ".log",
        lines: [
          "2026-07-08 09:12:03 | run " + pad2(i) + " | Epoch 1/50 | loss 0.8421 | lr 1.0e-03",
          "2026-07-08 09:12:41 | run " + pad2(i) + " | Epoch 10/50 | loss 0.3117 | lr 5.0e-04",
          "2026-07-08 09:13:55 | run " + pad2(i) + " | Epoch 50/50 | loss 0.0873 | lr 1.0e-05",
          "2026-07-08 09:13:56 | run " + pad2(i) + " | Convergence reached after 50 epochs",
          "Final Accuracy: " + accuracy
        ]
      });
    }
    logs[2].lines.push("2026-07-08 09:13:40 | run 03 | error: CUDA out of memory, retrying with batch_size=8");
    logs[6].lines.push("2026-07-08 09:13:44 | run 07 | error: loss became NaN, stopped early");
    return logs;
  }

  var resultLogSetup = resultLogs().map(function (log) {
    return writeFile(log.path, log.lines);
  });

  window.SANDBOX_CASES_CH02 = [
    {
      id: "c2-pipe",
      title: "第二章：管道与重定向（200 行 access.log / result_*.log）",
      setup: [
        'cd "$HOME"',
        "rm -rf ai-materials",
        "mkdir -p ai-materials",
        "cd ai-materials",
        writeFile("access.log", accessLogLines())
      ].concat(resultLogSetup).concat([
        "ls -l"
      ])
    },
    {
      id: "c2-tools",
      title: "第二章：翻一遍 ai-materials 项目目录（数据、日志与隐藏文件）",
      setup: [
        'cd "$HOME"',
        "rm -rf ai-materials",
        "mkdir -p ai-materials/data ai-materials/logs ai-materials/models ai-materials/notebooks",
        "cd ai-materials",
        writeFile("data/samples.csv", [
          "sample_id,Fe,Ni,Cr,C,phase",
          "S-001,68.2,12.4,18.1,0.9,fcc",
          "S-002,71.5,9.8,17.2,1.1,fcc",
          "S-003,64.7,15.2,18.6,0.8,bcc",
          "S-004,69.9,11.1,17.9,1.0,fcc"
        ]),
        writeFile("data/tensile.csv", [
          "sample_id,temperature_C,strain_rate,yield_MPa,uts_MPa,elongation_pct",
          "S-001,25,1e-3,312,655,38.4",
          "S-002,25,1e-3,298,641,41.2",
          "S-003,25,1e-3,335,702,29.7",
          "S-004,25,1e-3,305,648,39.8"
        ]),
        writeFile("data/xrd_peaks.csv", [
          "sample_id,two_theta_deg,intensity,phase",
          "S-001,43.62,1820,fcc(111)",
          "S-001,50.74,940,fcc(200)",
          "S-001,74.61,310,fcc(220)"
        ]),
        writeFile("data/bandgap.csv", [
          "material,method,bandgap_eV,notes",
          "TiO2,DFT-PBE,1.82,underestimates gap",
          "TiO2,experiment,3.20,anatase",
          "ZnO,DFT-PBE,0.74,underestimates gap",
          "ZnO,experiment,3.37,wurtzite"
        ]),
        writeFile("notebooks/figures.csv", [
          "figure,source,description",
          "fig2a,data/tensile.csv,stress-strain curves",
          "fig2b,data/xrd_peaks.csv,xrd patterns"
        ]),
        writeFile("logs/train_2026_07_08.log", [
          "2026-07-08 21:04:12 | config configs/resnet50.yaml | device cuda:0",
          "2026-07-08 21:04:13 | epoch 1/200 | loss 2.311 | acc 0.102",
          "2026-07-08 21:07:48 | epoch 20/200 | loss 0.842 | acc 0.681",
          "2026-07-08 21:12:31 | epoch 50/200 | loss 0.517 | acc 0.794",
          "2026-07-08 21:13:02 | checkpoint saved to models/resnet50_epoch50.pt"
        ]),
        writeFile("models/baseline.txt", [
          "baseline: resnet50, batch 32, lr 1e-3, cosine schedule",
          "best val acc: 0.812 (epoch 46)"
        ]),
        writeFile("README.md", [
          "# ai-materials",
          "",
          "材料成分、拉伸与 XRD 数据的处理脚本。",
          "数据在 data/，训练日志在 logs/，模型权重在 models/。"
        ]),
        writeFile("train.py", [
          "import torch",
          "import torch.nn as nn",
          "",
          "model = build_model()",
          "optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)"
        ]),
        writeFile(".gitignore", [
          "models/*.pt",
          "logs/*.log",
          "__pycache__/"
        ]),
        writeFile(".env", [
          "WANDB_PROJECT=ai-materials",
          "CUDA_VISIBLE_DEVICES=0"
        ]),
        "ls -a"
      ]
    },
    {
      id: "c2-glob",
      title: "第二章：通配符与 find（result_*.log / report-*.txt / archive/）",
      setup: [
        'cd "$HOME"',
        "rm -rf ai-materials",
        "mkdir -p ai-materials/archive/2025 ai-materials/archive/2026",
        "cd ai-materials"
      ].concat(resultLogSetup).concat([
        writeFile("report-01.txt", ["2026 年 7 月第 1 周实验周报", "完成 10 组材料成分筛选。"]),
        writeFile("report-02.txt", ["2026 年 7 月第 2 周实验周报", "补做拉伸测试，更新 tensile.csv。"]),
        writeFile("report-03.txt", ["2026 年 7 月第 3 周实验周报", "XRD 峰位复核完成。"]),
        writeFile("notes.md", ["# 待办", "- 整理 result_*.log 里的收敛结果", "- 备份原始数据"]),
        writeFile("data.csv", [
          "sample_id,Fe,Ni,Cr",
          "S-001,68.2,12.4,18.1",
          "S-002,71.5,9.8,17.2"
        ]),
        writeFile("archive/2025/old.txt", ["2025 年的旧实验记录，已归档。"]),
        writeFile("archive/2026/new.txt", ["2026 年的新实验记录。"]),
        "ls -l"
      ])
    }
  ];
})();
