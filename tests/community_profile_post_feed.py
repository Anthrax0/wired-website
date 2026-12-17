from pathlib import Path
from playwright.sync_api import sync_playwright
root = Path(__file__).resolve().parents[1]
app = (root / 'app.js').read_text()
code = app[app.index('function bindProfileFeedCard('):app.index('let communityDirectoryResult=')]
assert "posts.filter(post=>post.author_id===userId)" in app
assert "postsOnly.slice(0,profilePostLimit)" in app
assert "profilePostLimit+=10" in app
assert "const row=post=>renderPostCard(post)" in app
for engine in ("chromium","webkit"):
    with sync_playwright() as p:
        browser = getattr(p,engine).launch()
        page=browser.new_page(viewport={"width":390,"height":844})
        page.set_content('<main id="communityProfilePosts"><div class="wired-profile-post-feed" data-profile-feed-owner="member"></div></main>')
        page.add_style_tag(content=(root/'styles.css').read_text())
        page.add_script_tag(content="""
          const escapeHTML=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
          const state={user:{id:'viewer'},communityPostCollections:{saved:new Map(),featured:new Map()},quizResults:{}};
          const calls=[];
          const isCommunityWiki=p=>p.kind==='wiki', wikiTileMarkup=()=>'', communityPostImages=p=>p.metadata?.media_urls||[];
          const communityPostMediaMarkup=urls=>urls.map(u=>'<img width="100" src="'+escapeHTML(u)+'">').join('');
          const communityPostFeatureButton=()=>'',communityRepostMarkup=()=>'',communityPostActions=()=>'',accountPresenceMarkup=()=>'';
          const profileCommentsMarkup=()=>'<section class="profile-comments"><form><textarea></textarea><button>Comment</button></form></section>';
          const togglePostReaction=async(id,reaction,b,refresh)=>{calls.push([id,reaction]);await refresh()};
          const voteOnPost=async(id,v,b,refresh)=>{calls.push([id,v]);await refresh()};
          const toggleCommunityPostCollection=async()=>{},bindQuizPlay=()=>{};
          const bindCommunityPostComments=(section,post,refresh)=>{section.querySelector('form').onsubmit=e=>{e.preventDefault();calls.push([post.id,'comment']);refresh()}};
          const refresh=async()=>calls.push('refresh');
          """+code)
        page.evaluate("""() => {
          const post={id:'p1',author_id:'member',title:'Rune’s post',body:'Full body\\nSecond line <not HTML>',kind:'post',created_at:'2026-12-16',metadata:{media_urls:['https://example.invalid/image.png']},reaction_counts:{like:3}};
          const host=document.querySelector('.wired-profile-post-feed');
          host.innerHTML=renderPostCard(post);
          bindProfileFeedCard(host.firstElementChild,post,'community',refresh);
        }""")
        assert page.locator('.wired-post-title').inner_text()=='Rune’s post'
        assert 'Second line <not HTML>' in page.locator('.wired-post-body').inner_text()
        assert page.locator('.wired-post-body').evaluate("(e)=>getComputedStyle(e).whiteSpace")=='pre-wrap'
        assert page.locator('.wired-profile-post-feed img').count()==1
        page.get_by_role('button',name='React like').click()
        assert page.evaluate("calls[0]")==['p1','like']
        page.get_by_role('button',name='Comment',exact=True).click()
        assert page.evaluate("calls.includes('refresh')")
        assert page.evaluate("calls.some(c=>Array.isArray(c)&&c[1]==='comment')")
        assert page.locator('.post').evaluate("(e)=>e.getBoundingClientRect().right<=innerWidth")
        browser.close()
