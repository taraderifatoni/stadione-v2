#!/usr/bin/env python3
"""Build mag2.html / car2.html from *.tpl.html using brand.js (all brand parts live in brand.js)."""
import re,json,sys,os
d=os.path.dirname(os.path.abspath(__file__))
b=json.loads(re.search(r'window\.BRAND=(\{.*\})',open(d+'/brand.js').read(),re.S).group(1))
c=b['colors']
tok={'@INK@':c['ink'],'@RED@':c['accent2'],'@MAR@':c['accent'],'@CRM@':c['cream'],'@MARL@':c['accent_light'],'@MARD@':c['accent_dark'],'@SYMBOL_W@':b['symbol_white'],'@LOGO_W@':b['logo_white']}
for f in ['mag2','car2']:
    s=open(f'{d}/{f}.tpl.html').read()
    for k,v in tok.items():s=s.replace(k,v)
    open(f'{d}/{f}.html','w').write(s)
print('built')
