/*
 * 第 5 章：Git。
 * 默认镜像 debian-tools 已装好 git，可直接在这里加 init/add/commit/branch 练习。
 * 新增案例请写在 window.SANDBOX_CASES_CH05 数组里，id 用 c5- 前缀。
 * 约束：setup 幂等、不联网（用本地仓库，不要 git clone 外网）、秒级完成。
 */
(function () {
  "use strict";

  var writeFile = window.SANDBOX_HELPERS.writeFile;

  window.SANDBOX_CASES_CH05 = [
    {
      id: "c5-init",
      title: "第五章：第一个仓库（~/project 里三个还没被 Git 管的文件）",
      setup: [
        'cd "$HOME"',
        "rm -rf project",
        "mkdir -p project",
        "cd project",
        writeFile("train.py", [
          "import argparse",
          "import yaml",
          "",
          "import torch",
          "from torch.utils.data import DataLoader",
          "",
          "",
          "def load_config(path):",
          "    with open(path, encoding=\"utf-8\") as f:",
          "        return yaml.safe_load(f)",
          "",
          "",
          "def main():",
          "    args = argparse.ArgumentParser()",
          "    args.add_argument(\"--config\", default=\"config.yaml\")",
          "    opts = args.parse_args()",
          "",
          "    cfg = load_config(opts.config)",
          "    batch_size = 32",
          "    learning_rate = 0.01",
          "    epochs = 100",
          "    print(f\"batch_size={batch_size} lr={learning_rate} epochs={epochs}\")",
          "    print(f\"dataset={cfg['data']['train']} device={cfg['train']['device']}\")",
          "",
          "",
          "if __name__ == \"__main__\":",
          "    main()"
        ]),
        writeFile("config.yaml", [
          "model:",
          "  name: resnet18",
          "  num_classes: 10",
          "data:",
          "  train: data/raw/train",
          "  val: data/raw/val",
          "  batch_size: 32",
          "train:",
          "  learning_rate: 0.01",
          "  epochs: 100",
          "  device: cuda:0"
        ]),
        writeFile("README.md", [
          "# 电池材料图像分类",
          "",
          "用 ResNet-18 对 SEM 图像做相分类（layered / spinel / olivine）。",
          "",
          "## 跑起来",
          "",
          "    python train.py --config config.yaml",
          "",
          "数据放在 `data/raw/`，检查点写到 `checkpoints/`。"
        ]),
        "ls -l"
      ]
    },
    {
      id: "c5-log",
      title: "第五章：三次提交的仓库（看历史、比差异）",
      setup: [
        'cd "$HOME"',
        "mkdir -p sandbox-lab",
        "rm -rf sandbox-lab/git-log",
        "mkdir -p sandbox-lab/git-log",
        "cd sandbox-lab/git-log",
        "git init -b main",
        writeFile("train.py", [
          "import yaml",
          "",
          "import torch",
          "from torch.utils.data import DataLoader",
          "",
          "",
          "def main():",
          "    with open(\"config.yaml\", encoding=\"utf-8\") as f:",
          "        cfg = yaml.safe_load(f)",
          "    batch_size = 32",
          "    learning_rate = 0.01",
          "    print(f\"batch_size={batch_size} lr={learning_rate}\")",
          "",
          "",
          "if __name__ == \"__main__\":",
          "    main()"
        ]),
        writeFile("config.yaml", [
          "model:",
          "  name: resnet18",
          "data:",
          "  train: data/raw/train",
          "  batch_size: 32",
          "train:",
          "  learning_rate: 0.01",
          "  epochs: 100"
        ]),
        writeFile("README.md", [
          "# 电池材料图像分类",
          "",
          "用 ResNet-18 对 SEM 图像做相分类。",
          "",
          "    python train.py"
        ]),
        "git add train.py config.yaml README.md",
        "git -c user.name=\"Li Hua\" -c user.email=\"lihua@example.edu.cn\" commit -m \"初始提交：训练脚本与配置\"",
        writeFile("data_loader.py", [
          "import os",
          "",
          "from torch.utils.data import DataLoader",
          "from torchvision import datasets, transforms",
          "",
          "",
          "def build_loader(root, batch_size=32, workers=4):",
          "    tf = transforms.Compose([",
          "        transforms.Resize((224, 224)),",
          "        transforms.ToTensor(),",
          "    ])",
          "    ds = datasets.ImageFolder(root, transform=tf)",
          "    return DataLoader(ds, batch_size=batch_size, shuffle=True, num_workers=workers)",
          "",
          "",
          "if __name__ == \"__main__\":",
          "    loader = build_loader(os.path.join(\"data\", \"raw\", \"train\"))",
          "    print(f\"{len(loader.dataset)} images in {len(loader)} batches\")"
        ]),
        writeFile("train.py", [
          "import yaml",
          "",
          "import torch",
          "from data_loader import build_loader",
          "",
          "",
          "def main():",
          "    with open(\"config.yaml\", encoding=\"utf-8\") as f:",
          "        cfg = yaml.safe_load(f)",
          "    loader = build_loader(cfg[\"data\"][\"train\"], batch_size=cfg[\"data\"][\"batch_size\"])",
          "    learning_rate = 0.01",
          "    print(f\"{len(loader.dataset)} images, lr={learning_rate}\")",
          "",
          "",
          "if __name__ == \"__main__\":",
          "    main()"
        ]),
        "git add train.py data_loader.py",
        "git -c user.name=\"Li Hua\" -c user.email=\"lihua@example.edu.cn\" commit -m \"补充数据加载器\"",
        writeFile("train.py", [
          "import yaml",
          "",
          "import torch",
          "from data_loader import build_loader",
          "",
          "",
          "def main():",
          "    with open(\"config.yaml\", encoding=\"utf-8\") as f:",
          "        cfg = yaml.safe_load(f)",
          "    loader = build_loader(cfg[\"data\"][\"train\"], batch_size=cfg[\"data\"][\"batch_size\"])",
          "    learning_rate = 0.001",
          "    print(f\"{len(loader.dataset)} images, lr={learning_rate}\")",
          "",
          "",
          "if __name__ == \"__main__\":",
          "    main()"
        ]),
        "git add train.py",
        "git -c user.name=\"Li Hua\" -c user.email=\"lihua@example.edu.cn\" commit -m \"把学习率调到 0.001\"",
        "git --no-pager log --oneline"
      ]
    }
  ];
})();
