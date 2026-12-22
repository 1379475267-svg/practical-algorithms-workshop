# 实用算法工具箱

食堂该先做多少份饭？四位乘客先送谁？上一批型材的尾料能不能接着用？四个离线工具都带有可以改动的样例、对照方案和测试记录。

**在 GitHub 上选择 Code → Download ZIP，完整解压后双击 [打开作品集.html](打开作品集.html)。** 已经克隆仓库时可直接打开。用 Chrome 或 Edge 即可，运行不需要安装 Node 或 Python。仓库中的 HTML 链接用于查看文件，实际操作请在本机打开。

![饭量簿根据模拟预报给出首批用量与补餐预留](evidence/screens/meal-home.png)

## 试用

从入口选择工具，也可以直接打开 `dist` 里的单个 HTML。刷新或退出前从「文件」保存完整 JSON。导入样例会替换当前内容，请先导出。表格支持 CSV 及从 Excel 复制的制表符文本，不能直接读取 xlsx。单份导入文件上限 2.5 MB。

[82 秒字幕操作演示](output/饭量簿-离线演示.mp4)使用实际离线 Chrome 画面，按步骤剪辑，增加了高亮和说明，无配音。[6 页 Word 手册](output/docx/项目说明与试点手册.docx)最后两页为空白试点表。浏览器若下载文件，请到解压目录内的 output 文件夹直接打开。

| 场景 | 工具与使用说明 | 可核对的结果 |
|---|---|---|
| 食堂备餐 | [饭量簿](dist/饭量簿.html)　[操作与回测](docs/01-饭量簿交接.md) | 南特 2019 年 11,629 个站点日，当天修正的平均绝对偏差从 21.97 到 20.96 份。多备有所增加，未测校园节约 |
| 多站接驳 | [归线](dist/归线.html)　[四人四站](docs/02-归线交接.md) | 3,960 组分区模拟任务，用次月车程估计总用时比最近优先低 3.05%，101 组更慢 |
| 型材下料 | [余尺](dist/余尺.html)　[连续订单](docs/03-余尺交接.md) | 新一组 480 个模拟订单，常规买 1,702 根，单笔节料 1,749 根，连续周转 1,684 根 |
| 无障碍通行 | [连步](dist/连步.html)　[完整评估](docs/附录-连步完整评估.md) | 120 组模拟路网中 11 组覆盖人次更多，109 组持平。共多 185 人次，方案估价合计多 55,500 元。未作真实工程试验 |

## 验收材料

- [简要交接](阶段验收.md)保存第一次未通过的项目、修正和复测结果。两个阶段的命令输出见 [主验收](evidence/accept-first.txt) 和 [补充验收](evidence/accept-other.txt)。
- [数据口径](data/README.md) · [GitHub 参考项目与依赖许可](docs/GitHub与许可.md) · [现场验证清单](docs/现场验证清单.md)
- samples 存放模拟订单、时间矩阵、可继续操作的 JSON 和空白 CSV。evidence/screens 是实跑界面。evidence 中 csv.gz、json.gz 可以用支持 gzip 的工具解压。运行时间依电脑和负载而变。

## 从源代码复现

工作环境为 Windows、Node.js 24.14.1、Python 3.12.10、Chrome 159、Edge 159。在解压后的项目根目录打开 PowerShell。首次装依赖需要联网或本机缓存。为保留原始验收记录，建议先复制一份再跑，脚本会重生成 dist、samples 和 evidence 中的对应产物。

```powershell
npm.cmd ci
python -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r scripts/requirements-check.txt
& .\.venv\Scripts\python.exe -X utf8 scripts/accept.py first
& .\.venv\Scripts\python.exe -X utf8 scripts/accept.py other
```

第一阶段从南特冻结表重建，运行全部类型检查、41 个测试和四个页面的离线演示，另做饭量簿双浏览器演练、逐日核对及连步 NetworkX 复核。第二阶段默认基于现有 TLC 汇总数据，复核归线和余尺。若另有上游原始文件，按[数据说明](data/README.md)准备后在第二条验收命令末尾附加 `--local-tlc`。录制这次验收时包含了这个步骤。

- 只需构建和基本测试时，完成 npm 安装后运行 `npm.cmd run verify`。单独检查 Excel 最后一行用 `node --test tests/imports.test.mjs`。浏览器路径可以通过 CHROME_PATH、EDGE_PATH 指定。双浏览器缺一时脚本会标记未安装的浏览器为 skipped，请检查实际 JSON。
- 源码目录中 meal、route、stock、access 分别对应四个原型，common 为通用校验与页面组件。求解核心在各自的 engine.ts，读写在 io.ts。测试在 tests，重现实验在 scripts。
- 可选重做交付材料时，`node scripts/capture-meal.mjs` 需 Chrome 和带 libass、libx264 的 FFmpeg 与 ffprobe。`python scripts/make_handbook.py` 需 python-docx 1.2.0，表格展示本版核验时的固定结果。重新生成后应复核数据、字体和分页。
- 离线版中没有服务器、云端存储、真实试点数据或联网地图。完整项目含研究用公开数据，未包含私人物料或用户账户信息。
