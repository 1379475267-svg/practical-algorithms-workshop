# GitHub 对照与第三方许可

以下链接固定到本次查看的 GitHub 版本，便于查阅原始问题和对照方案。各项目的求解逻辑在 `src` 中实现。没有把外部完整项目打包改名。阅读参考、离线浏览器内嵌依赖和开发时复核工具分开列出。

## 研究参考

| 用途 | 固定版本 | 借鉴内容与边界 | 仓库许可 |
|---|---|---|---|
| 饭量簿 | [Nixtla/statsforecast](https://github.com/Nixtla/statsforecast/tree/b395c419930c3e6530e9b284de9b1112b5fd6f16) | 季节性朴素预测和基线设计，未嵌入库 | Apache-2.0 |
| 饭量簿 | [skforecast/skforecast](https://github.com/skforecast/skforecast/tree/dd723a1e92ecfb476829ad49ac84179cf3c8a945) | 按时间顺序切分与滚动验证，未嵌入库 | BSD-3-Clause |
| 归线、余尺 | [google/or-tools](https://github.com/google/or-tools/tree/253e3fb025737dff3fce60df7107b561b47f3970) | 参考有时间窗的车辆路线案例。另用 Python CP-SAT 独立写出校验模型 | Apache-2.0 |
| 归线 | [VROOM-Project/vroom](https://github.com/VROOM-Project/vroom/tree/3408457e6aab65448edfe74ee575255279869401) | 比较车辆、停靠服务时间和时限的语义 | BSD-2-Clause |
| 归线 | [Project-OSRM/osrm-backend](https://github.com/Project-OSRM/osrm-backend/tree/c694f3e9cf8c389b7fe20fdc3740ca91aca91618) | 兼容 Table JSON 的时长、距离字段，未调用在线接口 | BSD-2-Clause |
| 余尺 | [emadehsan/csp](https://github.com/emadehsan/csp/tree/ece925f81e3a0a71ea7af58eaeec681c54e3f5e9) | 对照一维切割库存问题，未打包其求解器 | MIT |
| 余尺 | [fontanf/packingsolver](https://github.com/fontanf/packingsolver/tree/0e91b21376078aa6a2b5de145a5f0baed9a778eb) | 比较装箱和切割目标，未嵌入库 | MIT |
| 连步 | [ProjectSidewalk/SidewalkWebpage](https://github.com/ProjectSidewalk/SidewalkWebpage/tree/8fb7a880ae01ab691eb6cbd742481d5edcf466a4) | 学习障碍记录与复核流程 | MIT |
| 连步 | [OpenSidewalks Schema](https://github.com/OpenSidewalks/OpenSidewalks-Schema/tree/3e493590b060ebd22aa5f363d6f62ad17400569c) | 仅参考步行网络概念，未复制、改编或分发规范 | CC BY-ND 4.0，使用规范时另查原文 |
| 连步 | [GIScience/openrouteservice](https://github.com/GIScience/openrouteservice/tree/72d30dd2084708e26f5b52697a850ccb2e4865cf) | 通行条件概念参考，未集成服务或代码 | GPL-3.0 |
| 连步 | [networkx/networkx](https://github.com/networkx/networkx/tree/98365cc1f1ba823fcd60bbbaadf1e3292ceb2375) | 通过 Python 包复算最短路和预算前沿 | BSD-3-Clause |

## 随离线页面分发的组件

[锁定依赖](../package-lock.json)记录 npm 版本与完整性值。每个页面的「使用说明 → 开源组件许可」及[第三方许可原文](第三方许可.txt)均保留组件的版权和许可。

- [Preact](https://github.com/preactjs/preact) 10.29.8，MIT，界面渲染。
- [PapaParse](https://github.com/mholt/PapaParse) 5.7.2，MIT，表格读取和写入。
- [Lucide Preact](https://github.com/lucide-icons/lucide) 1.94.0，ISC，部分图标适用 MIT。

开发环境另用 TypeScript 5.9.3（Apache-2.0）、esbuild 0.28.2（MIT）、playwright-core 1.66.1（Apache-2.0）、OR-Tools 9.15.6755（Apache-2.0）、NetworkX 3.7（BSD-3-Clause）、DuckDB 2.0.1（MIT）。开发工具二进制及依赖目录不随包分发。复核时请安装锁定版本。数据授权和变换另见[数据来源](../data/README.md)。

本工具箱尚未指定整体开源许可证。上表的许可证分别适用于对应项目和组件。使用数据时请保留原始来源、日期与适用条款。
