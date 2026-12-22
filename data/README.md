# 数据与复现范围

## 饭量簿

来源为 Ville de Nantes 的 [Nombre de convives par jour et par cantine à Nantes depuis 2011](https://www.data.gouv.fr/datasets/nombre-de-convives-par-jour-et-par-cantine-a-nantes-depuis-2011)。适用 [Licence Ouverte / Open Licence 2.0](https://www.data.gouv.fr/pages/legal/licences/etalab-2-0)。保留生产者和更新日期，衍生数据不得暗示得到原单位背书。目录元数据更新字段为 2020-12-15，原始表实际记录延伸至 2022-05-24。导出文件获取于 2026-12-21 UTC。记录覆盖法国学校食堂，未包含本地高校实测。

- [压缩原始表](nantes-original.csv.gz)解压后 SHA-256 为 `8d1616c122900e0bad49dd1b16cd650fc70588b498442aa7e9ffcbddd6009ac2`。原文件用分号分隔。[字段和目录信息](nantes-fields.json) · [提取规则、计数和摘要](../src/meal/nantes-source.json)
- `python scripts/prepare_meals.py` 从冻结文件重建 2017–2019 年提取表。若用 `--fetch`，遇到版本变化会停止，不会覆盖已有研究输入。按[交接记录](../docs/01-饭量簿交接.md)的定义滚动回测。跨年复核和零实到敏感性使用原始表，不限于随浏览器打包的三年记录。
- 校园演练随机种子 1741，供餐日预报、实际、售罄和活动均为模拟。样例自带“合成样例”来源。请另用空白模板填写独立的本地记录。

## 归线

时间矩阵来自 [NYC TLC Yellow Taxi Trip Records](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page)，2025 年 1 月及 2 月上车记录，下载于 2026-12-22 UTC。[字段字典](https://www.nyc.gov/assets/tlc/downloads/pdf/data_dictionary_trip_records_yellow.pdf) · [纽约市开放数据使用说明](https://www.nyc.gov/opendata/get-started/FAQs)。按纽约市公开数据条款使用，未授予自拟的软件许可证。发布方不保证数据准确性。

[tlc-zone-times.json](tlc-zone-times.json)中有源文件 URL、散列、每月筛选数量、各区间中位数和样本量。未随包分发逐笔行程。默认用该聚合文件复算。重新处理原始数据可运行 `python scripts/prepare_tlc.py --fetch`，需 DuckDB 2.0.1、网络与约 120 MB 原始文件空间。已有原文件放在 `.research` 时可省略下载参数。工作日 09:00–15:59 上车，60–5,400 秒，1–263 不同分区。先固定一月分区，再读取二月评估矩阵。图示村名、路径、桥梁为虚构，不含实测线路图。

## 余尺与连步

余尺的单笔、补充、连续开发组、连续新组使用种子 20261222、913283、274009、675019。规格、价格、工艺、测量缩短情景均为模拟。连步的清禾校园例子和种子 193061 的 120 组路网也是构造数据。归线另有种子 20261221 的模拟班次。所有生成脚本和每组指标随附。没有真实采购、经费支出、用户调查或工程验收。外部许可证及使用边界见[开源来源](../docs/GitHub与许可.md)。
