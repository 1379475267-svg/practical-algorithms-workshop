![实用算法工具箱｜食堂备餐、多站接驳、型材下料与无障碍通行](docs/gallery/cover.svg)

<p align="center">
  <strong><a href="https://github.com/1379475267-svg/practical-algorithms-workshop/archive/refs/heads/main.zip">下载 ZIP</a></strong> ·
  <a href="output/饭量簿-离线演示.mp4">82 秒演示</a> ·
  <a href="output/docx/项目说明与试点手册.docx">使用手册</a> ·
  <a href="#运行与复现">复现步骤</a>
</p>

**解压后双击 `打开作品集.html`**，用 Chrome 或 Edge 就能试用。四个工具都带样例，计算在本机完成，无需账号、服务器或网络。只想带走一个工具，可以单独复制 `dist` 里对应的 HTML 文件。

## 四个工具，四个实际问题

<table>
<tr>
<td width="50%" valign="top">
<strong>饭量簿 · 食堂备餐</strong>
<p>午餐预报 480 份，先做多少？从「均衡」切到「保供」，再点「重新测算」。</p>
<a href="evidence/screens/meal-home.png"><picture><source media="(max-width: 600px)" srcset="docs/gallery/meal-narrow.png"><img src="docs/gallery/meal.png" width="100%" alt="饭量簿运行截图。模拟预报 480 份，建议备餐 465 份，首批 455 份，预留 10 份。"></picture></a>
<p><a href="docs/01-饭量簿交接.md">备餐步骤</a> · <a href="evidence/screens/meal-research.png">公开实验</a> · <a href="src/meal/engine.ts">算法源码</a></p>
</td>
<td width="50%" valign="top">
<strong>归线 · 多站接驳</strong>
<p>一辆车送四个人，先送谁？切换「全程最快」和「少绕行」，比较最长绕行时间。</p>
<a href="evidence/screens/route-home.png"><picture><source media="(max-width: 600px)" srcset="docs/gallery/route-narrow.png"><img src="docs/gallery/route.png" width="100%" alt="归线运行截图。四人返村的路线、送达顺序和到站时间，全程 41 分钟，行程 13.62 公里。"></picture></a>
<p><a href="docs/02-归线交接.md">四人四站</a> · <a href="evidence/screens/route-alternatives.png">方案对照</a> · <a href="src/route/engine.ts">算法源码</a></p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<strong>余尺 · 型材下料</strong>
<p>做展示架要切 12 件零件。先用两根旧料，再把合格的尾料登记入库，接着开下一单。</p>
<a href="evidence/screens/stock-home.png"><picture><source media="(max-width: 600px)" srcset="docs/gallery/stock-narrow.png"><img src="docs/gallery/stock.png" width="100%" alt="余尺运行截图。展示架 12 件零件的排料图，用掉两根旧料，计划采购三根新料。"></picture></a>
<p><a href="docs/03-余尺交接.md">两批订单</a> · <a href="evidence/screens/stock-ledger.png">余料台账</a> · <a href="src/stock/engine.ts">算法源码</a></p>
</td>
<td width="50%" valign="top">
<strong>连步 · 无障碍通行</strong>
<p>宿舍到教学楼有两处障碍。分别勾选 A、B，再同时勾选，看看整条路什么时候能走通。</p>
<a href="evidence/screens/access-home.png"><picture><source media="(max-width: 600px)" srcset="docs/gallery/access-narrow.png"><img src="docs/gallery/access.png" width="100%" alt="连步运行截图。清禾校园模拟路网中，同时改造 A、B 两段后，宿舍到教学楼的通路长 360 米。"></picture></a>
<p><a href="docs/附录-连步完整评估.md">完整评估</a> · <a href="evidence/screens/access-compare.png">方案比较</a> · <a href="src/access/engine.ts">算法源码</a></p>
</td>
</tr>
</table>

四张图都截自 Chrome 离线运行的内置模拟样例。点击图片可查看完整页面。[查看截图脚本](scripts/readme-screens.mjs)

## 先试一趟四人接驳

打开 [归线](dist/归线.html) 的「四人返村」样例。乘客在镇客运站同时上车，11:20 出发，每站停 1 分钟，不返程。四个下车点有 **24 种顺序**，其中 17 种能让所有人准点到达。

| 目标 | 下车顺序 | 总用时 | 最大绕行时间 |
| :--- | :--- | ---: | ---: |
| 全程最快 | 竹溪口 → 荷塘村 → 石桥村 → 新田社 | 41 分钟 | 31 分钟 |
| 少绕行 | 新田社 → 竹溪口 → 荷塘村 → 石桥村 | 43 分钟 | 23 分钟 |
| 里程最短 | 竹溪口 → 新田社 → 石桥村 → 荷塘村 | 43 分钟 | 25 分钟 |

这里的绕行时间指乘客比直接到达目的地多坐的时间。第一种方案和每次先去最近一站一样快。第二种方案让车多跑 **2 分钟**，把最长的额外乘车时间缩短了 **8 分钟**。打开「北桥封闭」，还能看到道路变化怎样影响顺序。

## 换一批数据，结果怎样

| 工具 | 比较范围 | 结果与局限 |
| :--- | :--- | :--- |
| [饭量簿](docs/01-饭量簿交接.md) | 法国南特 2019 年，11,629 个站点日 | 当天修正后，平均绝对偏差从 **21.97 份降至 20.96 份**。多备份数有所增加，尚未测量厨余变化。 |
| [归线](docs/02-归线交接.md) | 纽约出租车分区车程，3,960 组模拟任务 | 用一月数据排顺序、二月数据复算，总估计用时比最近优先低 **3.05%**。其中 101 组更慢。 |
| [余尺](docs/03-余尺交接.md) | 40 组连续模拟订单，每组 12 单 | 常规排法采购 **1,702 根**，单笔节料 1,749 根，连续周转 1,684 根。单笔损耗较低也可能让后续采购增加。 |
| [连步](docs/附录-连步完整评估.md) | 120 组模拟路网，组合枚举与逐段贪心 | 组合枚举覆盖 **30,068 人次**，逐段贪心覆盖 29,883 人次。11 组提高，109 组持平。预算上限相同，所选方案估价合计多 55,500 元。 |

这些数字来自公开记录回测和模拟实验。路线图仅供比较顺序，排料图与通行方案还需要现场核实。[数据来源与筛选条件](data/README.md) · [现场验证清单](docs/现场验证清单.md)

## 运行与复现

**直接使用**　可以从仓库的 **Code → Download ZIP** 下载，也可以克隆后打开根目录下的 [打开作品集.html](打开作品集.html)。GitHub 网页上的 HTML 链接用于查看文件，实际操作请在本机进行。

```bash
git clone https://github.com/1379475267-svg/practical-algorithms-workshop.git
```

**导入和保存**　可以导入 CSV 或粘贴 Excel 复制的制表符文本，单个文件上限 2.5 MB。暂不支持直接读取 `.xlsx`。刷新、关闭或导入其他样例前，请在「文件」中导出完整 JSON，方便下次继续。

[备餐空表](samples/饭量簿-空白模板.csv) · [四站时间矩阵](samples/归线-四站时间矩阵.csv) · [展示架需求](samples/余尺-展示架需求.csv) · [通行记录样例](samples/连步-现场记录示范.csv)

<details>
<summary><strong>开发与测试</strong>　TypeScript、Preact、Node.js 与浏览器检查</summary>

项目在 Windows、Node.js 24.14.1、Chrome 159 和 Edge 159 下验证。首次安装依赖需要联网或本机缓存。在项目根目录执行以下命令。

```powershell
npm.cmd ci
npm.cmd run verify
```

这条验证命令会做类型检查、运行 41 项测试、构建四个单文件页面、生成对照数据并执行浏览器检查。它会重写 `dist`、`samples` 和 `evidence` 中的部分文件，需要保留原记录时请先复制一份。

- 只构建页面可用 `npm.cmd run build`。只检查表格末行的空白列可用 `node --test tests/imports.test.mjs`。
- 构建后用 `node scripts/readme-screens.mjs` 重新截取四张预览。可用 `CHROME_PATH` 指定浏览器位置。
- `src/meal`、`src/route`、`src/stock`、`src/access` 分别对应四个工具。`engine.ts` 负责计算，`io.ts` 负责读写，`src/common` 放共享组件。

</details>

<details>
<summary><strong>复核实验</strong>　公开数据、独立求解与完整日志</summary>

记录使用 Python 3.12.10。完成上面的 npm 安装后，在项目根目录的 PowerShell 执行以下命令。

```powershell
python -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r scripts/requirements-check.txt
& .\.venv\Scripts\python.exe -X utf8 scripts/accept.py first
& .\.venv\Scripts\python.exe -X utf8 scripts/accept.py other
```

第一阶段重建南特数据，运行工程测试、饭量簿双浏览器演练、逐日核对和连步 NetworkX 复核。第二阶段用 TLC 汇总数据复核归线和余尺。按[数据说明](data/README.md)准备原始 TLC 文件后，可在最后一条命令末尾加 `--local-tlc` 重新生成矩阵。

可通过 `CHROME_PATH` 和 `EDGE_PATH` 指定浏览器。请检查 JSON 中是否有 `skipped`。CSV 和 JSON 压缩明细用 gzip 解压。演示片由实际浏览器画面剪辑并加字幕，重录需要 Chrome、FFmpeg 和 ffprobe。重新生成手册需要 python-docx 1.2.0，生成后请复核数据和分页。

[验收与失败记录](阶段验收.md) · [第一阶段日志](evidence/accept-first.txt) · [第二阶段日志](evidence/accept-other.txt) · [浏览器记录](evidence/ui.json)

</details>

## 来源与许可

[参考项目与版本](docs/GitHub与许可.md) · [第三方组件许可原文](docs/第三方许可.txt) · [数据来源及使用条件](data/README.md)

离线页面包含 Preact、PapaParse 和 Lucide 的许可说明。各组件和数据沿用各自条款，项目整体暂未指定开源许可证。
