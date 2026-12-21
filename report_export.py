"""Original SiteWatch report styling; standard-library DOCX writer."""
import html,io,re,zipfile
from xml.sax.saxutils import escape
import report_layout as layout
import report_charts as charts

def html_report(r):
 import reporting
 E=lambda v:html.escape(str(v if v is not None else '—'))
 figures=charts.model(r)
 blocks=layout.blocks(r);toc=''.join('<li class="level%s"><a href="#chapter%s">%s</a></li>'%(b[2],i,E(b[1])) for i,b in enumerate(blocks) if b[0]=='heading');body=''
 for i,b in enumerate(blocks):
  if b[0]=='heading':body+='<h%s id="chapter%s">%s</h%s>'%(b[2]+1,i,E(b[1]),b[2]+1)
  elif b[0]=='paragraph':body+='<p>'+E(b[1])+'</p>'
  elif b[0]=='chart':
   fig=figures.get(b[1]);body+=('<figure class="report-chart"><p><strong>'+E(charts.TITLES[b[1]])+'</strong></p>'+fig['scene'].svg()+'<figcaption>'+E(fig['caption'])+'</figcaption></figure>') if fig else '<p>该时间范围未保存此项图表所需数据，无法绘制趋势。</p>'
  elif b[0]=='pagebreak':body+='<div class="pagebreak"></div>'
  elif b[0]=='table':
   body+='<table><colgroup>'+''.join('<col style="width:%s%%">'%(w*100) for w in b[3])+'</colgroup><thead><tr>'+''.join('<th>'+E(x)+'</th>' for x in b[1])+'</tr></thead><tbody>'
   body+=''.join('<tr>'+''.join('<td>'+E(layout.display(x))+'</td>' for x in row)+'</tr>' for row in b[2]) if b[2] else '<tr><td colspan="%s">本周期无匹配记录</td></tr>'%len(b[1])
   body+='</tbody></table>'
 css='''.report-chart{margin:24px 0;break-inside:avoid}.report-chart svg{width:100%;height:auto;display:block}.report-chart figcaption{font-size:12px;color:#60756f;margin-top:10px}.cover-logo{width:85px;margin:0 auto 20px}.cover .brand{margin-bottom:40px!important}'''+'''@page{size:A4;margin:25.4mm 25mm}*{box-sizing:border-box}body{font:14px/1.8 "PingFang SC","Microsoft YaHei",sans-serif;color:#253d3a;margin:0;background:#edf2f0}main{max-width:900px;margin:auto;padding:60px;background:white}.brand{font-weight:700;letter-spacing:3px;color:#187d70}.cover{min-height:850px;display:flex;flex-direction:column;justify-content:center;text-align:center;page-break-after:always}.cover .brand{margin-bottom:80px}.cover h1{font-size:38px;line-height:1.5;color:#000;overflow-wrap:anywhere}.cover .org{font-size:21px}.cover .period{font-size:18px;margin:30px 0 80px}.cover small{color:#617671}.toc{page-break-after:always;padding:30px 0}.toc ul{list-style:none;padding:0}.toc li{margin:12px 0}.toc .level2{padding-left:24px}.toc a{color:#314d48;text-decoration:none}h2,h3{color:#000;page-break-after:avoid}h2{font-size:23px;margin:35px 0 20px}h3{font-size:17px;margin:25px 0 12px}p{overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;table-layout:fixed;margin:16px 0 24px;font-size:12px}td,th{border:1px solid #d9d9d9;padding:10px;overflow-wrap:anywhere;vertical-align:middle;text-align:left}th{background:#e5efed;color:#000}tbody tr:nth-child(even){background:#f8faf9}thead{display:table-header-group}tr{break-inside:avoid}.pagebreak{break-before:page}button{position:fixed;right:20px;top:20px;background:#187d70;color:#fff;border:0;border-radius:5px;padding:12px 20px;cursor:pointer}footer{font-size:11px;margin-top:30px;color:#60756f}@media print{body{background:#fff;font-size:10.5pt}main{padding:0;max-width:none}button{display:none}.cover{min-height:235mm}.cover h1{font-size:28pt}table{font-size:9pt}.toc{padding:0}.pagebreak{break-before:page}}'''
 return ('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>'+E(r['name'])+'</title><style>'+css+'</style><button onclick="print()">打印 / 保存 PDF</button><main><section class="cover"><div class="cover-logo">'+figures['logo']['scene'].svg()+'</div><p class="brand">观域 SITEWATCH</p><p class="org">'+E(layout.organization(r))+'</p><h1>'+E(r['name'])+'</h1><p class="period">'+E(layout.period(r))+'</p><small>生成时间 '+E(layout.local_time(r['createdAt']))+'<br>报告版本 '+E(reporting.TEMPLATES.get(r.get('template','technical')))+'<br>报告编号 '+E(r['id'])+'</small></section><nav class="toc"><h2>目录</h2><ul>'+toc+'</ul></nav>'+body+'<footer>观域 SiteWatch · 网站安全监测</footer></main></html>').encode()

def docx_report(r):
 import reporting
 def text(v):return escape(re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f]','',str(v if v is not None else '—')))
 def p(v,style='Normal',extra='',bookmark=None,link=None):
  run='<w:r><w:rPr><w:rFonts w:ascii="Arial Unicode MS" w:hAnsi="Arial Unicode MS" w:eastAsia="Arial Unicode MS"/></w:rPr><w:t xml:space="preserve">'+text(v)+'</w:t></w:r>'
  if bookmark is not None:run='<w:bookmarkStart w:id="%s" w:name="chapter%s"/>'%(bookmark,bookmark)+run+'<w:bookmarkEnd w:id="%s"/>'%bookmark
  if link is not None:run='<w:hyperlink w:anchor="chapter%s">'%link+run+'</w:hyperlink>'
  return '<w:p><w:pPr><w:pStyle w:val="'+style+'"/>'+extra+'</w:pPr>'+run+'</w:p>'
 br='<w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>'
 figures=charts.model(r);images=charts.png_assets(r,figures)
 def picture(key,width=5.77):
  fig=figures[key];scene=fig['scene'];cx=int(width*914400);cy=int(cx*scene.h/scene.w);index=list(images).index(key)+10
  return '<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="100" w:after="120"/></w:pPr><w:r><w:drawing><wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><wp:extent cx="%s" cy="%s"/><wp:docPr id="%s" name="%s" descr="%s"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="%s" name="%s"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="img%s"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="%s" cy="%s"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'%(cx,cy,index,key,text(fig['caption']),index,key,index,cx,cy)
 blocks=layout.blocks(r)
 body=picture('logo',.75)+p('观域 SITEWATCH','Brand','<w:jc w:val="center"/><w:spacing w:before="100" w:after="1000"/>')+p(layout.organization(r),'Subtitle')+p(r['name'],'Title')+p(layout.period(r),'Period')+p('生成时间  '+layout.local_time(r['createdAt']),'CoverMeta')+p('报告版本  '+reporting.TEMPLATES.get(r.get('template','technical'),'技术明细'),'CoverMeta')+p('报告编号  '+r['id'],'CoverMeta')+br+p('目录','ContentsTitle')
 for index,b in enumerate(blocks):
  if b[0]=='heading':body+=p(b[1],'TOC'+str(b[2]),link=index)
 body+=br
 def table(headers,rows,widths):
  widths=[round(x*8312) for x in widths]
  out='<w:tbl><w:tblPr><w:tblW w:w="8312" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>'+''.join('<w:'+k+' w:val="single" w:sz="4" w:color="D9D9D9"/>' for k in ['top','left','bottom','right','insideH','insideV'])+'</w:tblBorders><w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+''.join('<w:gridCol w:w="%s"/>'%w for w in widths)+'</w:tblGrid>'
  for n,row in enumerate([headers]+(rows or [['本周期无匹配记录']+['']*(len(headers)-1)])):
   out+='<w:tr><w:trPr>'+('<w:tblHeader/>' if n==0 else '')+'<w:cantSplit/></w:trPr>'
   for w,v in zip(widths,row):out+='<w:tc><w:tcPr><w:tcW w:w="%s" w:type="dxa"/><w:vAlign w:val="center"/><w:shd w:fill="%s"/></w:tcPr>'%(w,'E5EFED' if n==0 else 'F8FAF9' if n%2==0 else 'FFFFFF')+p(layout.display(v),'TableHeader' if n==0 else 'TableText')+'</w:tc>'
   out+='</w:tr>'
  return out+'</w:tbl>'+p('','TableGap')
 for index,b in enumerate(blocks):
  if b[0]=='heading':body+=p(b[1],'Heading'+str(b[2]),bookmark=index)
  elif b[0]=='paragraph':body+=p(b[1])
  elif b[0]=='chart':
   key=b[1]
   body+=(p(charts.TITLES[key],'FigureTitle')+picture(key)+p(figures[key]['caption'],'TableText')) if key in figures else p('该时间范围未保存此项图表所需数据，无法绘制趋势。')
  elif b[0]=='pagebreak':body+=br
  elif b[0]=='table':body+=table(b[1],b[2],b[3])
 ns='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'
 sect='<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1797" w:bottom="1440" w:left="1797" w:header="650" w:footer="650"/><w:titlePg/></w:sectPr>'
 doc='<?xml version="1.0" encoding="UTF-8"?><w:document '+ns+'><w:body>'+body+sect+'</w:body></w:document>'
 styles='<w:styles '+ns+'><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial Unicode MS" w:hAnsi="Arial Unicode MS" w:eastAsia="Arial Unicode MS"/><w:sz w:val="21"/><w:color w:val="000000"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="320" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
 for name,size,color,bold,props in [('Normal',21,'000000',False,''),('Title',56,'000000',True,'<w:jc w:val="center"/><w:spacing w:after="350"/>'),('Subtitle',30,'000000',False,'<w:jc w:val="center"/><w:spacing w:after="320"/>'),('Brand',28,'187D70',True,''),('Period',26,'000000',False,'<w:jc w:val="center"/><w:spacing w:before="650" w:after="1600"/>'),('CoverMeta',20,'536963',False,'<w:jc w:val="center"/>'),('Heading1',32,'000000',True,'<w:keepNext/><w:spacing w:before="260" w:after="220"/><w:outlineLvl w:val="0"/>'),('Heading2',26,'000000',True,'<w:keepNext/><w:spacing w:before="240" w:after="160"/><w:outlineLvl w:val="1"/>'),('TOC1',24,'000000',True,'<w:spacing w:before="190" w:after="100"/>'),('TOC2',21,'000000',False,'<w:ind w:left="360"/><w:spacing w:after="110"/>'),('TableHeader',18,'000000',True,'<w:spacing w:after="0" w:line="260" w:lineRule="auto"/>'),('TableText',18,'000000',False,'<w:spacing w:after="0" w:line="260" w:lineRule="auto"/>'),('TableGap',4,'000000',False,'<w:spacing w:after="80" w:line="80" w:lineRule="exact"/>')]:
  styles+='<w:style w:type="paragraph" w:styleId="'+name+'"><w:name w:val="'+name+'"/><w:pPr>'+props+'</w:pPr><w:rPr><w:sz w:val="'+str(size)+'"/><w:color w:val="'+color+'"/>'+('<w:b/>' if bold else '')+'</w:rPr></w:style>'
 styles+='<w:style w:type="paragraph" w:styleId="ContentsTitle"><w:name w:val="Contents Title"/><w:pPr><w:keepNext/><w:spacing w:after="220"/></w:pPr><w:rPr><w:sz w:val="32"/><w:b/></w:rPr></w:style>'
 styles+='<w:style w:type="paragraph" w:styleId="FigureTitle"><w:name w:val="Figure Title"/><w:pPr><w:keepNext/><w:spacing w:before="180" w:after="100"/></w:pPr><w:rPr><w:sz w:val="22"/><w:b/></w:rPr></w:style></w:styles>'
 header='<w:hdr '+ns+'>'+p('观域 SITEWATCH    网站安全监测报告','TableText')+'</w:hdr>'
 footer='<w:ftr '+ns+'><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t>观域 SiteWatch   第 </w:t></w:r><w:fldSimple w:instr="PAGE"/><w:r><w:t> 页</w:t></w:r></w:p></w:ftr>'
 content='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'+''.join('<Override PartName="/word/'+file+'.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.'+kind+'+xml"/>' for file,kind in [('document','document.main'),('styles','styles'),('header1','header'),('footer1','footer')])+'</Types>'
 relns='http://schemas.openxmlformats.org/package/2006/relationships';base='http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
 rels='<Relationships xmlns="'+relns+'">'+''.join('<Relationship Id="rId%s" Type="%s%s" Target="%s.xml"/>'%(n,base,t,f) for n,t,f in [(1,'styles','styles'),(2,'header','header1'),(3,'footer','footer1')])+''.join('<Relationship Id="img%s" Type="%simage" Target="media/%s.png"/>'%(list(images).index(key)+10,base,key) for key in images)+'</Relationships>'
 files={'[Content_Types].xml':content,'_rels/.rels':'<Relationships xmlns="'+relns+'"><Relationship Id="rId1" Type="'+base+'officeDocument" Target="word/document.xml"/></Relationships>','word/_rels/document.xml.rels':rels,'word/document.xml':doc,'word/styles.xml':styles,'word/header1.xml':header,'word/footer1.xml':footer}
 files.update({'word/media/'+key+'.png':value for key,value in images.items()})
 stream=io.BytesIO()
 with zipfile.ZipFile(stream,'w',zipfile.ZIP_DEFLATED) as z:
  for path,value in files.items():z.writestr(path,value)
 return stream.getvalue()
