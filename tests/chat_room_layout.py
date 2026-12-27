"""Exercise production chat markup with local messages and isolated service boundaries."""
import argparse
import os
import re
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

ROOT = Path(__file__).resolve().parents[1]
APP = (ROOT / 'app.js').read_text()


def declaration(name):
    pattern = rf'^(?:function|const|let) {name}\b.*?(?:\n\}}[;]?\n|\n\];\n)'
    start = re.search(rf'^(?:function|const|let) {name}\b[^\n]*', APP, re.M)
    if not start:
        raise ValueError(f'Missing declaration: {name}')
    if start[0].endswith(('}', ';')):
        return start[0]
    return re.search(pattern, APP, re.M | re.S)[0]


def fixture():
    styles = ('styles.css', 'wired-layout.css', 'wired-social.css', 'wired-livewire.css',
              'wired-livewire-staff-bubble.css')
    functions = (
        'escapeHTML', 'editableTextMarkup', 'accountPresenceMarkup', 'compactMemberAvatarMarkup',
        'aiBotBadge', 'isGlobalThread', 'directChatIdentity', 'bindChatProfiles', 'wiredChatMediaMenu', 'mountWiredGroupMediaButton',
        'chatReplyLabel', 'messageIsMine', 'WIRED_CHAT_STICKERS', 'WIRED_WATCH_SPOILER_PREFIX',
        'WIRED_YOUTUBE_PARTY_INVITE', 'WIRED_SHARED_BROWSER_INVITE', 'wiredWatchSpoilerBody',
        'chatBubbleStyles', 'chatVisibleBody', 'chatStickerMarkup', 'chatStickerPickerMarkup',
        'renderThreadMessages', 'chatViewportWidth', 'wiredWatchChatHeight', 'updateWatchChatHeight',
        'updateChatKeyboard', 'mountChatComposerShortcuts',
        'chatRoomIdentity', 'renderThread',
    )
    script = '\n'.join(map(declaration, functions))
    links = ''.join(f'<link rel="stylesheet" href="{name}">' for name in styles)
    return f'''<!doctype html><html lang="en" data-wired-theme="livewire"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>WIRED Chatroom Preview</title>{links}
<style>
body {{margin:0;padding:0;background:#101114}}
.preview-controls {{display:flex;justify-content:center;align-items:center;gap:6px;margin:8px auto;flex-wrap:wrap}}
.preview-controls button {{font-size:12px;padding:6px 10px;min-height:32px}}
.preview-controls button[aria-pressed=true] {{border-color:#f54258;color:#fff}}
#view {{max-width:760px;margin:auto;padding:0 8px}}
:root body #view .chat-window:not(.chat-keyboard-open) {{height:calc(100dvh - 62px);margin:0}}
</style>
<nav class="preview-controls" aria-label="Preview room">
<button id="previewGlobal" aria-pressed="true">Global chat</button>
<button id="previewCommunity" aria-pressed="false">Community chat</button>
</nav>
<main id="view"></main>
<script>
{script}
</script>
<script>
const $=id=>document.getElementById(id);
const state={{user:{{id:'alex'}},threads:[],messages:[]}};
const wiredOlderMessages={{}},wiredRouteHistory=[];
const noop=()=>{{}}, messageReactionsEnabled=()=>false, wiredYouTubeMarkup=()=>'';
const updateCommunitySidebar=noop, mountWiredWatchParty=noop, mountWiredCallButtons=noop,
 openWiredGroupMedia=noop, mountThreadMuteButton=noop, openWiredSharedMedia=noop,
 openWiredChatDisplaySettings=noop, openExtendedFlag=noop, openChatMessageSearch=noop,
 updateChatRejoinButton=noop, bindChatDraft=noop, bindChatStickerPicker=noop, attachMessageActions=noop,
 renderChatReplyTarget=noop, attachVoiceRecorder=noop, attachChatImages=noop, mountWiredMentionSuggestions=noop,
 mountWiredChatSendStatus=noop, mountWiredJumpLatest=noop, applyWiredChatDisplayPrefs=noop,
 mountChatSlowMode=noop, bindWiredYouTube=noop, updateWiredJumpLatest=noop, toggleFollowerInvitePanel=noop,
 openCommunityMemberProfile=noop, openMemberProfile=noop, openCommunitySection=noop, nav=noop,
 isWiredInboxRoute=()=>false, mountMemberRoomManagement=async()=>{{}}, wiredDialog=async()=>false;
const toast=noop, sendChatBody=async (body,button,done)=>{{done();return true;}};
function sendMessage(event){{
 event.preventDefault();
 const input=$('messageBody');
 if(!input.value.trim())return;
 state.messages.push({{id:'draft-'+state.messages.length,author_id:'alex',username:'Alex',body:input.value,created_at:new Date().toISOString()}});
 input.value='';input.dispatchEvent(new Event('input'));renderThreadMessages('bottom');
}}
function mountChatRoomAppearance(room,thread){{
 const description=room.querySelector('[data-room-description]');
 description.textContent=thread.community_id?'The community workshop for mods, art and late-night builds.':'A place to hang out and plan the next watch party.';
 description.hidden=false;
 room.querySelector('[data-room-info-empty]').hidden=true;
 if(!thread.community_id)return;
 const log=$('chatLog');
 log.classList.add('has-room-artwork');
 log.style.setProperty('--room-artwork','linear-gradient(145deg,#10151b,#24293f,#18433f)');
}}
function showRoom(community){{
 const thread={{id:'ea97b71a-f726-422d-8503-33dff77bfe41',kind:community?'community':'group',
  community_id:community?'techmythos':null, title:community?'TechMythos Workshop':'WIRED After Hours',
  member_count:community?128:12}};
 state.threads=[thread];state.activeThread=thread.id;state.page=community?'community':'chats';
 document.body.classList.toggle('wired-community-space',community);
 document.body.style.setProperty('--community-accent','#65d9c1');
 $('previewGlobal').setAttribute('aria-pressed',String(!community));
 $('previewCommunity').setAttribute('aria-pressed',String(community));
 const artwork=chatBubbleStyles.find(item=>item.family==='wired-staff-livewire')?.id;
 const samples=[
  {{author_id:'rex',username:'Rex',body:'Anyone around for a Watch Party later?'}},
  {{author_id:'alex',username:'Alex',body:'I can host after eight. Drop your picks here.',reply_to_id:'1'}},
  {{author_id:'rune',username:'Rune',is_test_bot:true,body:'[AI bot] I vote for the one with the haunted arcade.',reply_to_id:'2'}},
  {{author_id:'vox',username:'Vox',body:'[AI bot] is the label I saw in the old logs.'}},
  {{author_id:'rex',username:'Rex',body:'⚡',chatBubbleItemId:artwork}},
 ];
 state.messages=Array.from({{length:20}},(_,i)=>({{...samples[i%samples.length],id:String(i+1),
  created_at:new Date(2026,11,16,19,i).toISOString()}}));
 renderThread();
}}
$('previewGlobal').onclick=()=>showRoom(false);
$('previewCommunity').onclick=()=>showRoom(true);
showRoom(false);
window.visualViewport?.addEventListener('resize',updateChatKeyboard);
document.addEventListener('focusin',updateChatKeyboard);
document.addEventListener('focusout',()=>requestAnimationFrame(updateChatKeyboard));
</script>
<script src="wired-livewire-staff-bubble.js"></script></html>'''


def run():
    from playwright.sync_api import sync_playwright

    out = ROOT / 'test-results'
    out.mkdir(exist_ok=True)
    markup = fixture()
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=ROOT))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as playwright:
            for engine in ('chromium', 'webkit'):
                executable = os.environ.get(f'WIRED_TEST_{engine.upper()}')
                browser = getattr(playwright, engine).launch(executable_path=executable)
                for width in (320, 390, 768, 1280):
                    page = browser.new_page(viewport={'width': width, 'height': 844}, has_touch=width <= 390)
                    errors = []
                    page.on('pageerror', lambda error: errors.append(str(error)))
                    page.route('**/room-layout-test', lambda route: route.fulfill(body=markup, content_type='text/html'))
                    page.goto(f'http://127.0.0.1:{server.server_port}/room-layout-test')
                    for community in (False, True):
                        scope = 'Community' if community else 'Global'
                        page.get_by_role('button', name=f'{scope} chat', exact=True).click()
                        title = page.locator('#wiredChatRoomTitle')
                        assert ('128 members' if community else '12 members') in title.inner_text()
                        log = page.locator('#chatLog')
                        assert log.evaluate('e => e.scrollHeight > e.clientHeight && e.clientHeight > 100')
                        assert page.locator('.chat-window-header').bounding_box()['height'] <= 65
                        assert page.locator('#backChats').evaluate('e => getComputedStyle(e).borderWidth === "0px"')
                        assert page.locator('#messageBody').evaluate('e => parseInt(getComputedStyle(e).borderRadius) >= 22')
                        assert log.locator('.message-bubble').first.evaluate('e => getComputedStyle(e).borderWidth === "0px"')
                        if community:
                            assert log.evaluate('e => getComputedStyle(e).backgroundImage.includes("linear-gradient")')
                        assert log.locator('canvas').count() >= 1
                        assert page.locator('.chat-message-row > .wired-compact-avatar').count() == 20
                        assert page.locator('time[datetime]').count() == 20
                        assert log.get_by_text('I vote for the one with the haunted arcade.', exact=True).count() == 4
                        assert log.get_by_text('[AI bot] is the label I saw in the old logs.', exact=True).count() == 4
                        assert log.locator('[data-jump-chat-reply]').first.bounding_box()['height'] < 32
                        options = page.get_by_label('Chat Options').first
                        for label, selector in (('Room Information', '#wiredChatRoomInfo'), ('AI Chat Replies', '#wiredAiReplyControls')):
                            dialog = page.locator(selector)
                            assert not dialog.is_visible()
                            options.click()
                            menu = page.locator('[data-wired-media-menu]')
                            screen_share = menu.locator('[data-chat-menu-action="screen-share"]')
                            assert screen_share.count() == 1
                            assert screen_share.inner_text() == 'Start Screen Sharing'
                            group_media = menu.locator('[data-group-media]')
                            assert group_media.count() == 1
                            assert group_media.inner_text() == 'Group Voice'
                            media_group = menu.locator('[data-chat-menu-group="media"]')
                            assert not group_media.is_visible()
                            assert not screen_share.is_visible()
                            media_group.click()
                            assert group_media.is_visible()
                            assert screen_share.is_visible()
                            media_group.click()
                            assert not group_media.is_visible()
                            assert not screen_share.is_visible()
                            group = menu.locator('[data-chat-menu-group="' + ('room' if label == 'Room Information' else 'settings') + '"]')
                            action = menu.get_by_role('button', name=label, exact=True, include_hidden=True)
                            assert not action.is_visible()
                            assert group.get_attribute('aria-expanded') == 'false'
                            group.click()
                            assert group.get_attribute('aria-expanded') == 'true'
                            assert action.is_visible()
                            group.click()
                            assert not action.is_visible()
                            group.click()
                            action.click()
                            assert not menu.is_visible()
                            assert dialog.is_visible()
                            dialog.get_by_role('button', name='Close', exact=True).click()
                            assert not dialog.is_visible()
                        add = page.get_by_role('button', name='Attachments', exact=True)
                        add.click()
                        assert page.get_by_role('button', name='Photo / GIF', exact=True).is_visible()
                        add.click()
                        assert not page.locator('.chat-attachments').is_visible()
                        if width <= 390:
                            page.locator('#messageBody').focus()
                            page.set_viewport_size({'width': width, 'height': 380})
                            page.evaluate('updateChatKeyboard()')
                            assert page.locator('.chat-window').evaluate('e => e.classList.contains("chat-keyboard-open")')
                            send = page.get_by_role('button', name='Send message')
                            rect = send.bounding_box()
                            assert rect['y'] + rect['height'] <= 381 and rect['width'] >= 44
                            page.locator('#messageBody').fill('Keyboard-open test')
                            send.click()
                            assert log.get_by_text('Keyboard-open test', exact=True).is_visible()
                            page.screenshot(path=str(out / f'room-{engine}-{width}-{scope}-keyboard.png'))
                            page.locator('#messageBody').blur()
                            page.set_viewport_size({'width': width, 'height': 844})
                            page.evaluate('updateChatKeyboard()')
                        page.screenshot(path=str(out / f'room-{engine}-{width}-{scope}.png'))
                        if width <= 768:
                            page.evaluate("""() => {
                                const chat = document.querySelector('.chat-window');
                                const dock = document.createElement('nav');
                                dock.id = 'communityDock';
                                dock.style.cssText = 'display:block!important;position:fixed!important;inset:auto 0 0!important;height:64px!important;width:100%!important;box-sizing:border-box!important;visibility:visible!important;transform:none!important';
                                document.body.append(dock);
                                const footer = document.createElement('footer');
                                footer.textContent = 'Site footer';
                                document.body.append(footer);
                                const watch = document.createElement('section');
                                watch.id = 'wiredWatchParty';
                                watch.setAttribute('data-watch-active','');
                                watch.innerHTML = '<div data-watch-panel style="height:140px">Watch Party fixture</div>';
                                document.querySelector('#chatLog').before(watch);
                                updateChatKeyboard();
                            }""")
                            # Default video view, paused/initial playback and explicit chat view
                            # must all fill the room, rather than only the latter.
                            for mode in ('video', 'paused', 'chat'):
                                page.evaluate("""mode => {
                                    const chat = document.querySelector('.chat-window');
                                    const watch = document.querySelector('#wiredWatchParty');
                                    watch.toggleAttribute('data-watch-active',mode !== 'paused');
                                    chat.toggleAttribute('data-watch-chat-view',mode === 'chat');
                                    updateChatKeyboard();
                                }""", mode)
                                room_rect = page.locator('.chat-window').bounding_box()
                                composer_rect = page.locator('#messageForm').bounding_box()
                                dock_rect = page.locator('#communityDock').bounding_box()
                                assert abs(room_rect['y'] + room_rect['height'] - dock_rect['y']) <= 2, (mode, room_rect, dock_rect)
                                assert abs(composer_rect['y'] + composer_rect['height'] - dock_rect['y']) <= 4, (mode, composer_rect, dock_rect)
                                assert log.evaluate('e => e.clientHeight > 100 && e.scrollHeight > e.clientHeight')
                                assert not page.locator('body > footer').is_visible()
                                page.screenshot(path=str(out / f'room-{engine}-{width}-{scope}-watch-{mode}.png'))
                            page.evaluate("""() => {
                                document.querySelector('#wiredWatchParty [data-watch-panel]').hidden = true;
                                updateChatKeyboard();
                            }""")
                            assert page.locator('body > footer').is_visible()
                            assert page.locator('.chat-window').evaluate("e => !e.style.getPropertyValue('--watch-chat-height')")
                            page.evaluate("""() => {
                                document.querySelector('#wiredWatchParty').remove();
                                document.querySelector('#communityDock').remove();
                                document.querySelector('body > footer').remove();
                                document.querySelector('.chat-window').removeAttribute('data-watch-chat-view');
                                updateChatKeyboard();
                            }""")
                        assert not errors, errors
                    page.close()
                browser.close()
                print(f'{engine}: global and community passed at 320, 390, 768 and 1280px')
    finally:
        server.shutdown()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--preview', type=Path)
    args = parser.parse_args()
    if args.preview:
        args.preview.write_text(fixture())
    else:
        run()
