from pathlib import Path
from playwright.sync_api import sync_playwright
root = Path(__file__).resolve().parents[1]
app = (root / 'app.js').read_text()
part = app[app.index('const communityTitleFonts='):app.index('let communityProfileRequest=')]
assert "const titles=titleRows.data||[];" in app
assert "select('title,title_color,title_font')" in app
with sync_playwright() as p:
    for engine in ("chromium", "webkit"):
        browser = getattr(p, engine).launch()
        page = browser.new_page(viewport={"width":390,"height":844})
        page.set_content('<ul id="badges" class="community-profile-titles"></ul>')
        page.add_style_tag(content=(root/'styles.css').read_text())
        page.add_script_tag(content="""
        const escapeHTML = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
        const state={user:{id:'staff'}};
        const rows=[{title:'Legacy',title_color:null,title_font:'default'}];
        const sb={from:()=>({
          insert:async row=>{rows.push(row);return {error:null}},
          select:()=>({eq(){return this},order(){return this},then(resolve){resolve({data:rows.map(r=>({...r})),error:null})}}),
          delete:()=>({eq(key,value){if(key==='title')this.title=value;return this},select(){return this},async single(){rows.splice(rows.findIndex(r=>r.title===this.title),1);return {error:null}}})
        })};
        const errorText=e=>String(e);
        function openProfileReportDialog(title,html){
          const dialog=document.createElement('dialog');
          dialog.innerHTML=html+'<button data-profile-report-close>Close</button>';
          document.body.append(dialog);dialog.showModal();return dialog;
        }
        """+part)
        page.evaluate("manageCommunityProfileTitles(document.querySelector('#badges'),'community','member','Rune',rows.map(r=>({...r})),true)")
        page.locator('[name=title]').fill('HBIC 🤖')
        page.locator('[name=theme_color]').uncheck()
        page.locator('[name=title_color]').fill('#ff0000')
        page.locator('[name=title_font]').select_option('mono')
        preview=page.locator('[data-title-preview] li')
        assert preview.inner_text()=='HBIC 🤖'
        assert preview.evaluate("(el)=>getComputedStyle(el).color")=='rgb(255, 0, 0)'
        assert 'Courier' in preview.evaluate("(el)=>getComputedStyle(el).fontFamily")
        page.get_by_role('button',name='Add Title').click()
        page.wait_for_function("document.querySelector('#badges').children.length===2")
        assert page.locator('#badges li').nth(1).inner_text()=='HBIC 🤖'
        assert page.locator('#badges li').first.get_attribute('style') is None
        assert page.evaluate("rows[1].title_font")=='mono'
        assert page.evaluate("rows[1].title_color")=='#ff0000'
        page.locator('[data-remove-title="1"]').click()
        page.wait_for_function("document.querySelector('#badges').children.length===1")
        assert page.evaluate("""communityTitleStyle({title_color:'red;display:none',title_font:'__proto__'})""")==''
        page.locator('[data-profile-report-close]').click()
        page.evaluate("manageCommunityProfileTitles(document.querySelector('#badges'),'community','staff','Self',rows.map(r=>({...r})),false)")
        assert page.locator('dialog[open] form').count()==0
        browser.close()
