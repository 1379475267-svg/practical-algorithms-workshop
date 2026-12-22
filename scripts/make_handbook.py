"""Rebuild the editable internal field guide with python-docx 1.2."""
import json
from datetime import datetime, timezone
from pathlib import Path
from docx import Document
from docx.shared import Inches,Pt,RGBColor
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT, WD_ROW_HEIGHT_RULE
from docx.enum.text import WD_ALIGN_PARAGRAPH as Align
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT
root=Path(__file__).resolve().parents[1]
def report(name):return json.loads((root/'evidence'/name).read_bytes())
assert all(report(f'accept-{x}.json')['result']=='passed' for x in ['first','other'])
assert report('accept-first.json')['tests']['pass']==41
assert report('meal-audit.json')['summary'][0]['stats']['model']['cost']==243796
assert report('route-transfer.json')['result']['worse']==101
assert report('stock-chains.json')['result'][2]['totals']['rotating']==1684
assert report('access-summary.json')['totals']['served']==30068
d=Document()
d.core_properties.title='实用算法工具箱使用与试点手册'
d.core_properties.author=''
d.core_properties.last_modified_by=''
d.core_properties.comments=''
d.core_properties.subject='四个离线工具的验证记录、使用边界和空白记录表'
d.core_properties.created=d.core_properties.modified=datetime.now(timezone.utc)
s=d.sections[0]
s.page_width=Inches(8.5);s.page_height=Inches(11)
s.left_margin=s.right_margin=s.top_margin=s.bottom_margin=Inches(1)
s.footer_distance=Inches(.47)
def tag(name,**args):
    node=OxmlElement('w:'+name)
    for k,v in args.items():node.set(qn('w:'+k),str(v))
    return node

def font(prop):
    faces=prop.find(qn('w:rFonts'))
    if faces is None:faces=tag('rFonts');prop.append(faces)
    faces.attrib.clear()
    for k in ['ascii','hAnsi','cs','eastAsia']:
        faces.set(qn('w:'+k),'Microsoft YaHei' if k=='eastAsia' else 'Times New Roman')
    spacing=prop.find(qn('w:spacing'))
    if spacing is not None:prop.remove(spacing)

for key,size in [('Normal',12),('Title',18),('Heading 1',15),('Heading 2',13),('Footer',10),('List Bullet',12)]:
    st=d.styles[key];font(st.element.get_or_add_rPr())
    st.font.size=Pt(size);st.font.bold=key in ['Heading 1','Heading 2','Title']
    st.font.color.rgb=RGBColor.from_string('000000')
    pf=st.paragraph_format;pf.space_before=Pt(11 if key.startswith('Heading') else 0)
    pf.space_after=Pt(6);pf.line_spacing=Pt({'Title':25,'Heading 1':22,'Heading 2':19,'Footer':14}.get(key,17))
    pf.keep_with_next=key.startswith('Heading') or key=='Title'
    pf.widow_control=True
    for item in st.element.iter(qn('w:pBdr')):item.getparent().remove(item)
f=s.footer.paragraphs[0];f.alignment=Align.CENTER
f._p.append(tag('fldSimple',instr='PAGE'))
def link(p,label,url):
    a=OxmlElement('w:hyperlink');a.set(qn('r:id'),p.part.relate_to(url,RT.HYPERLINK,is_external=True))
    r=tag('r');style=tag('rPr');font(style)
    style.append(tag('color',val='155381'));style.append(tag('u',val='single'))
    r.append(style);t=tag('t');t.text=label;r.append(t);a.append(r);p._p.append(a)
def p(*values,small=False,bold=False):
    q=d.add_paragraph()
    for v in values:
        if isinstance(v,tuple):link(q,*v)
        else:
            r=q.add_run(v);r.bold=bold
            if small:r.font.size=Pt(10.5);r.font.color.rgb=RGBColor.from_string('45515D')
    return q
def h(label):return d.add_heading(label,level=2)
def new(label):
    head=d.add_heading(label,level=1);head.paragraph_format.page_break_before=True;head.paragraph_format.space_before=Pt(0)
def step(n,key,rest):
    q=d.add_paragraph()
    q.add_run(f'{n}. {key}  ').bold=True;q.add_run(rest)
    q.paragraph_format.left_indent=Pt(15);q.paragraph_format.first_line_indent=Pt(-15)
def table(head,rows,widths,nums=(),blank=None,minh=.30):
    assert abs(sum(widths)-6.5)<.001
    t=d.add_table(rows=0,cols=len(head));t.autofit=False;t.alignment=WD_TABLE_ALIGNMENT.CENTER
    for c,w in zip(t.columns,widths):c.width=Inches(w)
    pr=t._tbl.tblPr
    bd=tag('tblBorders')
    for k in ['top','left','bottom','right','insideH','insideV']:bd.append(tag(k,val='single',sz=5,color='D9D9D9'))
    pr.append(bd)
    margins=tag('tblCellMar')
    for k,v in [('top',32),('left',84),('bottom',32),('right',84)]:margins.append(tag(k,type='dxa',w=v))
    pr.append(margins)
    for i,data in enumerate([head,*rows]):
        assert len(data)==len(head)
        row=t.add_row()
        row.height=Inches(.255 if i==0 else (minh if not blank else blank-.060));row.height_rule=WD_ROW_HEIGHT_RULE.AT_LEAST
        props=row._tr.get_or_add_trPr();props.append(tag('cantSplit'))
        if not i:props.append(tag('tblHeader'))
        for j,(v,cell,w) in enumerate(zip(data,row.cells,widths)):
            cell.width=Inches(w);cell.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
            cell._tc.get_or_add_tcPr().append(tag('shd',fill='DDE9F0' if not i else ('F5F8FA' if i%2==0 and not blank else 'FFFFFF')))
            a=cell.paragraphs[0];a.paragraph_format.space_before=Pt(0);a.paragraph_format.space_after=Pt(0)
            a.paragraph_format.line_spacing=Pt(14.5);a.alignment=Align.RIGHT if j in nums else Align.LEFT
            r=a.add_run(v);r.bold=not i;r.font.size=Pt(10.5)
    return t
def note(*v):
    q=p(*v,small=True);q.paragraph_format.space_before=Pt(5)

d.add_paragraph('实用算法工具箱使用与试点手册','Title')
p('离线版，2026 年 12 月 22 日。先解压作品包，双击「打开作品集.html」。四个程序都在本机浏览器运行。刷新或退出前，先在「文件」中导出完整 JSON。')
h('优先验证哪个项目')
table(['顺位与项目','现场要回答的问题','已有证据与缺口'],[
['1　饭量簿','已有预报，先做多少份？','有历史实到，缺本地试点及称重。'],
['2　归线','一车四人，先送谁？','有公开车程，缺本地多站车次。'],
['3　余尺','余料下一单还能用吗？','可逐根对账，订单全为模拟。']],[1.24,2.38,2.88])
p('优先做饭量簿。它同时具备原始参照、逐日实到和事前计划留存，可以直接设计一窗一餐的平行试验。若能取得合法的班车区间记录，归线也值得优先考虑。')
h('已完成的验收')
p('构建和 41 项自动化测试全部通过。四项原型共 40 组 Chrome 离线检查通过。饭量簿在 Chrome 和 Edge 各核对 12 组设定、270 个结果值。运行记录存于 evidence 文件夹。')
p('第一轮连步导入测试在异步读取完成前取值，已保留失败记录。改成等待文件窗口关闭后，原断言通过。另已验证 TSV 末行连续四格为空时可导入，少一列则拒绝。')
h('为什么连步暂列备选')
p('120 组模拟校园中，组合枚举比逐段贪心多覆盖 185 人次，合计 30,068 对 29,883。11 组更高，109 组持平。预算上限相同，所选方案估价却多出 55,500 元。单例的 77 对 48 人次不能替代总体结果。')
h('在哪里查看算法和数据来源')
p('预测基线、区间时间矩阵和切割目标分别参考 ',('StatsForecast','https://github.com/Nixtla/statsforecast'),'、',('OSRM','https://github.com/Project-OSRM/osrm-backend'),' 和 ',('PackingSolver','https://github.com/fontanf/packingsolver'),'。在 docs 文件夹的「GitHub与许可」中可查具体版本和组件许可。数据来源、筛选条件和模拟种子见 data 文件夹的 README。')

new('饭量簿如何从预报得到备餐量')
p('用一个窗口的一种餐次做对照。输入决策时已经知道的预报量，只看决策日之前的正常营业日。售罄可能掩盖真实需求，须单独记录。')
h('三步走完模拟班次')
step(1,'比较策略','打开饭量簿，模拟预报 480 份。均衡时建议 465 份，首批 455，预留 10。切换保供并重算，建议变为 480。')
step(2,'关页后接续','切回均衡并重算，留存人工计划 492。保存完整文件并关闭。重新打开后导入，在「就餐记录」补录实到 468。两项绝对偏差为 24、3。模拟例不进入本地同期统计。')
step(3,'复查失败日','进「公开实验」，选择提前 21 天和同等权重，先看退步。核对站点 705 的最大退步日，先看建议，后看当天实到。')
h('用同一批站点日比较')
p(('南特市学校食堂记录','https://www.data.gouv.fr/datasets/nombre-de-convives-par-jour-et-par-cantine-a-nantes-depuis-2011'),'在 2019 年有 87 组符合条件的序列，共 11,629 个站点日。表内为绝对偏差总和，单位为份。前三行参照为原预报，末行改为同星期历史中位数。')
table(['决策时点','参照','等权情景','饭量簿','退步序列'],[
['供餐当天修正','255,536','247,083','243,796','19'],
['提前 14 天','255,536','251,093','251,109','46'],
['提前 21 天','255,536','251,897','252,216','47'],
['提前 21 天无预报','291,012','269,633','263,349','7']],[1.88,1.14,1.18,1.10,1.2],(1,2,3,4))
note('来源为 Ville de Nantes，目录更新于 2020 年 12 月 15 日，适用 ',('Licence Ouverte 2.0','https://www.data.gouv.fr/pages/legal/licences/etalab-2-0'),'。')
h('如何理解预测偏差')
p('用最近 48 个正常日建立需求情景。已知预报时用历史预报误差修正，否则取实到。按星期和时间远近加权，用少备与多备的代价确定分位点，比较相邻整批。')
p('原预报通常提前两到三周。当天更新的平均偏差由 21.97 降至 20.96 份，但多备从 182,598 增至 183,666 份。提前 21 天的结果略逊于等权情景，2022 年截至 5 月 24 日甚至比原预报高 16.72%。不能据此宣称减少了厨余。')

new('归线如何安排四位乘客下车')
p('同车乘客已经到齐。司机输入起点、四个下车点、人数、停靠时长及最迟到达时间。程序比较给定矩阵下的全部 24 种顺序，其中模拟样例有 17 种可以全部准点。')
h('以 11:20 发车的模拟班次演示')
table(['目标','从镇客运站出发的下车顺序','分钟','公里','最多多坐'],[
['全程最快','竹溪口、荷塘村、石桥村、新田社','41','13.62','31 分钟'],
['少绕行','新田社、竹溪口、荷塘村、石桥村','43','14.90','23 分钟'],
['里程最短','竹溪口、新田社、石桥村、荷塘村','43','13.41','25 分钟']],[.96,3.17,.58,.73,1.06],(2,3,4))
note('全程含每站停靠 1 分钟，不返程。首行到站时间依次为 11:27、11:39、11:48、12:00，末站结束时刻为 12:01。')
step(1,'先看基线','按登记顺序为 67 分钟。每次去最近的下一站也能用 41 分钟。此例的价值在于多用 2 分钟全程时间，可以让最吃亏的一位乘客少绕 8 分钟。')
step(2,'模拟迟到','切回全程最快，进「司机行程单」，把首站实到改成出发后 9 分钟。将待行路段耗时改到 135%，检查是否保留首站实际到达时间 11:29。')
step(3,'换月复查','打开「跨月复算」，看一月选定的顺序在二月是否更快。选退步任务，最差的模拟组合比最近优先多用 320.5 秒。')
h('两个试验各自说明什么')
p('240 个模拟班次覆盖 3 至 8 站。不强调准点时，最近优先合计 13,164 分钟，枚举为 12,323 分钟。先保准点时迟到从 550 人次降至 135 人次，总时长升至 13,755 分钟。两个目标不能合并宣传。')
p(('纽约市出租车管理部门的公开行程','https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page'),'用于计算区间中位时间。固定 12 区，用一月选顺序，以二月重算。3,960 组中更快 1,582 组，持平 2,277 组，更慢 101 组，总估计用时低 3.05%。')
p('区间由真实记录聚合，任务为组合模拟，重复使用了同一批区间。没有本地实车验证。路线图是示意图，不能代替导航。',small=True)
h('如何手工核对')
p('先把四站 24 种顺序逐一算出，再分别检查单行时间差异、座位超限、停靠分钟和截止时间。最多 8 站，并且不处理中途接人和多车协作。')

new('余尺如何把余料带到下一批')
p('同截面、同材质的型材按毫米计量。每根投入应恰好等于成品净长、锯缝、修边与余段之和。单价只用于估算整根采购费用。')
h('展示架的两批订单')
step(1,'核对排法','默认 12 个零件，原料每根 3,000 mm。已有 1,590 和 1,070 mm 两根余料。常规排法买 4 根，推荐买 3 根。本例模拟单价为每根 48 元。')
step(2,'逐根对账','在切割清单中核对 5 根投入。材料总长 11,660 mm，其中成品 10,710、可留 728、损耗 222 mm。留用下限为 300 mm。')
step(3,'结转余料','登记时模拟一根尾段由 364 缩短为 290 mm。只有另一根 364 mm 入库。下一批做 1 个 300 mm 成品，含锯缝和修边后仍可用库存完成。')
h('单笔节料为什么会多买')
p('在 180 个彼此独立的模拟订单上，常规排法买 807 根，单笔优化买 800 根。损耗从 59,267 降至 28,245 mm。另做连续试验，每种方案单独结转库存。以下是新一组 40 条序列每条 12 单的总计，按计划尾长入库。')
table(['排法','新料根数','损耗 mm','期末库存 mm'],[
['常规排法','1,702','202,774','188,416'],
['单笔节料','1,749','97,939','434,251'],
['连续周转','1,684','180,992','156,198']],[1.64,1.34,1.62,1.90],(1,2,3))
note('数据为生成订单。三种方法均从空库存开始，成品净长相同。完整结果含开发组和每根可留余段缩短 5 mm 的补充情景。')
p('单笔节料优先少买，再减少本次损耗，容易积累刚超过下限的短料。连续周转会优先保留更长的可用余段，比常规少买 18 根，仍有 7 组损耗更高。这一启发式规则不能证明多单整体最优。')
h('验证范围')
p('Python 逐根复核 28,722 根投入，检查两种优化模式共 3,840 个单笔目标。另用 ',('OR-Tools','https://github.com/google/or-tools'),' 核查单笔样本，保留初次模型超时记录。项目只作材料计划，不提供机床指令。')
p('真实订单需测量锯缝、修边和报废料，核对期末库存及可复用情况。未包含人工、存储和残值成本。',small=True)

new('空白记录表一　一个窗口的一次餐前对照')
p('获得授权后每天复制一页。只填窗口代号与汇总数量，不记录个人信息。')
table(['记录项','现场填写','记录项','现场填写'],[
['窗口代号','','供餐日期',''],['餐次','','决策时刻',''],['预报可得时刻','','记录编号','']],[1.39,1.86,1.39,1.86],blank=.38)
h('餐前先填人工计划，随后揭晓程序建议')
table(['项目','留空待填','填写说明'],[
['事先预报量','','未知请留空，实际为零可填 0'],
['原人工计划量','','由窗口独立决定，单位为份'],
['每批份数和产能','','注明提前天数和少备、多备权重'],
['程序建议量','','完整 JSON 另存并记录文件名'],
['实际决定备餐量','','按食堂原流程决定，注明调整理由']],[1.6,1.85,3.05],blank=.37)
h('餐后登记，异常日也要保留')
table(['项目','留空待填','填写说明'],[
['实际就餐份数','','按事先约定的同一计数口径登记'],
['实际制作总量','','含首批和加做的数量'],
['实际未售份数','','记录去向，勿直接换算成厨余量'],
['厨余净重及单位','','有独立称重才填，注明是否去皮'],
['状态与异常说明','','正常、售罄、特殊活动或停餐']],[1.6,1.85,3.05],blank=.37)
h('复核与保留')
p('分别核算人工和程序相对实到的绝对偏差。保留售罄日及剔除理由。')
p('原始记录位置、漏记及更正原因____________________________________________',small=True)

new('空白记录表二　接驳与下料复核')
p('取得授权后分区填写。只用站点和材料代号，避免写入个人或单位敏感信息。',small=True)
h('接驳班次')
p('班次代号____________　日期____________　发车时刻________　是否返程________')
table(['站点代号','人数','最迟分钟','停靠分钟','预计到站','实际到站'],[['']*6 for _ in range(4)],[1.18,.67,1.12,1.12,1.20,1.21],blank=.37)
note('另存时段一致的方向用时矩阵。最迟分钟相对发车时刻计算，无法取得的区间留作待核。')
table(['方案','全程分钟','迟到人数','最大多坐分钟','变更理由'],[[v,'','','',''] for v in ['原顺序','最近优先','程序建议']],[1.22,1.00,1.00,1.48,1.80],blank=.34)
h('单规格型材批次')
p('批次______　定长______　锯缝______　修边______　留用下限______')
table(['材料号','投入','成品净长','锯缝合计','总修边','实测尾段','入库编号'],[['']*7 for _ in range(5)],[.84,.66,1.05,1.06,.80,1.03,1.06],blank=.36)
note('长度按毫米记录。保留短尾及报废原因。下单前核对上单入库编号和当前库存。')
p('下一单使用情况或偏差说明________________________________________________',small=True)
dest=root/'output'/'docx'/'项目说明与试点手册.docx'
dest.parent.mkdir(exist_ok=True,parents=True)
d.save(dest)
print(dest)
