#!/usr/bin/env python3
"""Server-side PDF export (ReportLab); isolated from the web-service interpreter."""
import html,io,json,os,sys
from pathlib import Path
import reporting
import report_layout as layout
import report_charts as charts

def create(report):
 from reportlab.lib import colors
 from reportlab.lib.enums import TA_LEFT,TA_CENTER
 from reportlab.lib.pagesizes import A4
 from reportlab.lib.styles import ParagraphStyle
 from reportlab.pdfbase import pdfmetrics
 from reportlab.pdfbase.ttfonts import TTFont
 from reportlab.pdfbase.cidfonts import UnicodeCIDFont
 from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,Table,TableStyle,LongTable,PageBreak,Image,CondPageBreak
 font='SiteWatchChinese';candidates=[os.environ.get('SITEWATCH_REPORT_FONT',''),'/System/Library/Fonts/STHeiti Light.ttc','/System/Library/Fonts/Supplemental/Songti.ttc','/usr/share/fonts/truetype/wqy/wqy-microhei.ttc']
 embedded=False
 for file in candidates:
  if file and Path(file).is_file():
   try:pdfmetrics.registerFont(TTFont(font,file,subfontIndex=0));embedded=True;break
   except Exception:continue
 if not embedded:font='STSong-Light';pdfmetrics.registerFont(UnicodeCIDFont(font))
 stream=io.BytesIO();doc=SimpleDocTemplate(stream,pagesize=A4,rightMargin=70,leftMargin=70,topMargin=65,bottomMargin=55,title=report['name'],author='观域 SiteWatch')
 styles={key:ParagraphStyle(key,fontName=font,fontSize=size,leading=leading,textColor=colors.HexColor("#"+color),spaceAfter=after,wordWrap='CJK',splitLongWords=True) for key,size,leading,color,after in [('title',23,31,'000000',17),('h1',14,21,'000000',12),('body',9,15,'31465E',9),('small',7.5,12,'738297',8),('cell',7.5,12,'31465E',2)]}
 styles['h1'].keepWithNext=False
 styles['h2']=ParagraphStyle('h2',parent=styles['h1'],fontSize=11,leading=17,spaceAfter=8)
 styles['figure']=ParagraphStyle('figure',parent=styles['h2'],fontSize=10,leading=15)
 styles['toc1']=ParagraphStyle('toc1',parent=styles['body'],fontSize=11,spaceBefore=5,spaceAfter=4)
 styles['toc2']=ParagraphStyle('toc2',parent=styles['body'],leftIndent=16,spaceAfter=3)
 def para(value,kind='body'):return Paragraph(html.escape(str(value if value is not None else '—')).replace('\n','<br/>'),styles[kind])
 styles['cover']=ParagraphStyle('cover',parent=styles['title'],alignment=TA_CENTER,fontSize=28,leading=42,spaceAfter=28)
 styles['center']=ParagraphStyle('center',parent=styles['body'],alignment=TA_CENTER,fontSize=13,leading=24,spaceAfter=20)
 def grid(headers,rows,widths):
  rows=rows or [['本周期无匹配记录']+['']*(len(headers)-1)]
  table=LongTable([[para(layout.display(x),'cell') for x in row] for row in [headers]+rows],colWidths=[(A4[0]-140)*w for w in widths],repeatRows=1,hAlign='LEFT')
  table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#E5EFED')),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#F8FAF9')]),('GRID',(0,0),(-1,-1),.35,colors.HexColor('#D9D9D9')),('VALIGN',(0,0),(-1,-1),'MIDDLE'),('LEFTPADDING',(0,0),(-1,-1),6),('RIGHTPADDING',(0,0),(-1,-1),6),('TOPPADDING',(0,0),(-1,-1),7),('BOTTOMPADDING',(0,0),(-1,-1),7)]));story.extend([table,Spacer(1,12)])
 figures=charts.model(report);images=charts.png_assets(report,figures)
 blocks=layout.blocks(report)
 story=[Spacer(1,20),Image(io.BytesIO(images['logo']),width=60,height=60),Spacer(1,12),para('观域 SITEWATCH','center'),Spacer(1,65),para(layout.organization(report),'center'),para(report['name'],'cover'),para(layout.period(report),'center'),Spacer(1,90),para('生成时间 '+layout.local_time(report['createdAt']),'center'),para(reporting.TEMPLATES.get(report.get('template','technical')),'center'),PageBreak(),para('目录','title')]
 for b in blocks:
  if b[0]=='heading':story.append(para(b[1],'toc'+str(b[2])))
 story.append(PageBreak())
 for b in blocks:
  if b[0]=='heading':story.extend([CondPageBreak(90),Spacer(1,12),para(b[1],'h'+str(b[2]))])
  elif b[0]=='paragraph':story.append(para(b[1]))
  elif b[0]=='chart':
   key=b[1]
   if key in figures:
    scene=figures[key]['scene'];story.extend([CondPageBreak((A4[0]-140)*scene.h/scene.w+75),para(charts.TITLES[key],'figure'),Image(io.BytesIO(images[key]),width=A4[0]-140,height=(A4[0]-140)*scene.h/scene.w),Spacer(1,8),para(figures[key]['caption'],'small')])
   else:story.append(para('该时间范围未保存此项图表所需数据，无法绘制趋势。','small'))
  elif b[0]=='pagebreak':story.append(PageBreak())
  elif b[0]=='table':grid(b[1],b[2],b[3])
 def page_header(canvas,doc):
  if doc.page==1:return
  canvas.saveState();canvas.setFont(font,9);canvas.setFillColor(colors.HexColor('#187D70'));canvas.drawString(70,A4[1]-35,'观域 SITEWATCH');canvas.setFillColor(colors.HexColor('#536963'));canvas.drawRightString(A4[0]-70,30,'第 %s 页'%doc.page);canvas.restoreState()
 doc.build(story,onFirstPage=page_header,onLaterPages=page_header);return stream.getvalue()
if __name__=='__main__':
 try:sys.stdout.buffer.write(create(json.load(sys.stdin)))
 except ImportError:sys.stderr.write('PDF 导出需要 ReportLab；配置 SITEWATCH_REPORT_PYTHON 或安装 requirements-report.txt');sys.exit(1)
 except Exception as ex:sys.stderr.write('PDF 导出失败：'+str(ex)[:500]);sys.exit(1)
