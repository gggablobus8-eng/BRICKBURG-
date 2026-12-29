/* Brickburg static version. With config.js filled in, posts are shared through Supabase;
   without it, everything is kept in this browser's localStorage. */
(function(){
"use strict";
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CATS=[["BRICKBURG",[["general","General Discussion","Talk about anything and say hi."],["news","News and Announcements","What is new around town."]]],["GAMES",[["games","Game Talk","Favourite games, tips and finds."],["trade","Trading Post","Show off items and talk trades."]]],["BUILDING",[["builds","Builders' Corner","Share what you made."],["script","Scripting Help","Ask and answer Lua questions."]]],["EVERYTHING ELSE",[["offtopic","Off Topic","Music, pets, homework breaks."]]]];
const FORUM={};CATS.forEach(c=>c[1].forEach(f=>{FORUM[f[0]]=f[1]}));
const COLORS=["red","blue","green","purple","orange","teal"];
const SKINS=COLORS.map(c=>"kid-"+c).concat(["robot","cat","frog","wizard","knight","ghost"]);
/* A new member is a "new kid" whose shirt colour comes from their name. */
const kidFor=n=>"preset:kid-"+COLORS[String(n).trim().toLowerCase().split("").reduce((a,c)=>a+c.charCodeAt(0),0)%6];
const skinSrc=s=>{s=String(s||'');if(s.indexOf('preset:')===0&&SKINS.indexOf(s.slice(7))>-1)return 'https://raw.githubusercontent.com/gggablobus8-eng/BRICKBURG-/main/images/skins/'+s.slice(7)+'.png';return /^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(s)?s:'https://raw.githubusercontent.com/gggablobus8-eng/BRICKBURG-/main/images/skins/kid-red.png'};

const T0=Date.UTC(2026,11,20,15,0);
const EX={members:{exm:{name:"MayorMango",skin:"preset:kid-orange"}},threads:{exwelcome:{forum:"general",title:"Welcome to Brickburg!",by:"exm",at:T0}},posts:{exp1:{t:"exwelcome",by:"exm",at:T0,body:"Hi everyone! Make your card, pick a skin, and introduce yourself here."}}};

const KEY='brickburg.static.v1';
const rid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
let L={threads:{},posts:{},members:{},me:null};
const CFG=window.BB_SHARED||{};
const SHARED=!!(CFG.url&&CFG.key);
let S={threads:{},posts:{},members:{},notice:'',locked:false},loaded=false,seen='';
try{const s=JSON.parse(localStorage.getItem(KEY));if(s)L=Object.assign(L,s)}catch(e){}
const note=t=>{$('#note').innerHTML=t?'<div class="note">'+esc(t)+'</div>':''};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(L));note('')}catch(e){note('Your browser would not save that, so it will be gone when you close the page.')}};
/* Posts published in posts.txt (in the same folder as index.html) are shown to every visitor. */
let PUB={threads:{},posts:{},members:{}};
const all=c=>{
  if(SHARED)return S[c];
  const o=Object.assign({},EX[c],PUB[c],L[c]);
  Object.keys(L.gone||{}).forEach(id=>{delete o[id]});
  return o;
};
const member=k=>all('members')[k]||{name:'Guest',skin:'preset:kid-red'};
const me=()=>L.me?L.members[L.me]:null;
const mine=p=>SHARED?!!p.mine:p.by===L.me;
const token=()=>{if(!L.token){const a=new Uint8Array(24);crypto.getRandomValues(a);L.token=Array.prototype.map.call(a,x=>('0'+x.toString(16)).slice(-2)).join('');save()}return L.token};

/* ---------- the shared board ---------- */
function rpc(fn,args){
  const url=CFG.url.replace(/\/+$/,'').replace(/\/rest\/v1$/,'')+'/rest/v1/rpc/'+fn;
  return fetch(url,{method:'POST',headers:{apikey:CFG.key,'Content-Type':'application/json'},body:JSON.stringify(args)})
    .then(r=>{if(!r.ok)throw new Error(r.status);return r.json()});
}
const DOWN='Could not reach the shared board. Check config.js and that you ran the SQL file.';
function pull(){
  if(!SHARED)return Promise.resolve();
  return rpc('bb_load',{p_token:token()}).then(d=>{
    const text=JSON.stringify(d),changed=text!==seen;seen=text;
    const map=a=>a.reduce((o,x)=>{o[x.id]=x;return o},{});
    S={threads:map(d.threads),posts:map(d.posts),members:d.members,notice:d.notice,locked:d.locked};
    loaded=true;note('');return changed;
  }).catch(()=>{note(DOWN)});
}
/* Both return a promise of {thread: id} or {error: text}. */
function addPost(forum,thread,title,body){
  if(SHARED)return rpc('bb_post',{p_forum:forum,p_thread:thread,p_title:title,p_name:me().name,p_skin:me().skin,p_body:body,p_token:token()})
    .then(r=>r.error?r:pull().then(()=>r)).catch(()=>({error:DOWN}));
  const at=Date.now();
  if(!thread){thread=rid();L.threads[thread]={forum:forum,title:title,by:L.me,at:at}}
  L.posts[rid()]={t:thread,by:L.me,at:at,body:body};save();
  return Promise.resolve({thread:thread});
}
function removePost(pid,t){
  if(SHARED)return rpc('bb_delete',{p_post:pid,p_token:token()}).then(r=>r.error?r:pull().then(()=>r)).catch(()=>({error:DOWN}));
  L.gone=L.gone||{};   // remembered, so a published copy does not come back
  if(t.ps[0].id===pid){t.ps.forEach(x=>{delete L.posts[x.id];L.gone[x.id]=1});delete L.threads[t.id];L.gone[t.id]=1}
  else{delete L.posts[pid];L.gone[pid]=1}
  save();return Promise.resolve({});
}
const nm=k=>esc(member(k).name);
const when=t=>new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});

/* One card per name: logging in again with the same name brings it back. */
function login(name,skin){
  name=String(name).trim().replace(/\s+/g,' ');
  if(!/^[A-Za-z0-9_ ]{3,20}$/.test(name))return 'Use 3 to 20 letters, numbers, spaces or _.';
  if(name.toLowerCase()==='mayormango')return 'That name is taken.';
  const id=Object.keys(L.members).filter(k=>L.members[k].name.toLowerCase()===name.toLowerCase())[0]||rid();
  const old=L.members[id];
  L.members[id]={name:name,skin:skin||(old?old.skin:kidFor(name))};
  L.me=id;save();return '';
}

function data(){
  const T=all('threads'),P=all('posts');
  return Object.keys(T).map(id=>{
    const ps=Object.keys(P).filter(p=>P[p].t===id).map(p=>Object.assign({id:p},P[p])).sort((a,b)=>a.at-b.at);
    return Object.assign({id:id,ps:ps,last:ps[ps.length-1]||T[id]},T[id],{by:ps[0]?ps[0].by:T[id].by});
  });
}

const view=$('#view');
let cur=location.hash.slice(1),query='',chosen=null,quote='';
const go=h=>{if(location.hash==='#'+h)route();else location.hash=h};
const crumbs=a=>'<p><a href="#home">Brickburg Forum</a>'+a+'</p>';
const lastCell=p=>p?when(p.at)+'<br />by '+nm(p.by):'No posts yet';
const needCard='<div class="form">You need a member card to post. <a href="#card"><b>Make one here</b></a>.</div>';
const folder='<td class="ico"><img src="https://raw.githubusercontent.com/gggablobus8-eng/BRICKBURG-/main/images/folder.png" width="32" height="29" alt="" /></td>';

function home(){
  const d=data();
  view.innerHTML='<table class="grid"><tr><th colspan="2">Forum</th><th class="hide">Threads</th><th class="hide">Posts</th><th>Last Post</th></tr>'+
  CATS.map(c=>'<tr class="cat"><td colspan="5">'+c[0]+'</td></tr>'+c[1].map(f=>{
    const ts=d.filter(t=>t.forum===f[0]),ps=ts.reduce((a,t)=>a.concat(t.ps),[]).sort((a,b)=>b.at-a.at);
    return '<tr>'+folder+'<td><a href="#forum-'+f[0]+'"><b>'+f[1]+'</b></a><br />'+f[2]+'</td><td class="n hide">'+ts.length+'</td><td class="n hide">'+ps.length+'</td><td class="last">'+lastCell(ps[0])+'</td></tr>';
  }).join('')).join('')+'</table><p class="sm">'+(SHARED?'Shared board':'Saved on this device')+'</p>'+
  '<p><input type="button" id="savetxt" value="Save posts.txt" /> <input type="button" id="savepdf" value="Save posts.pdf" /></p>';
  $('#savetxt').onclick=()=>download('posts.txt',new Blob([asText()],{type:'text/plain;charset=utf-8'}));
  $('#savepdf').onclick=()=>download('posts.pdf',new Blob([asPdf(asText(true))],{type:'application/pdf'}));
}

function forum(f){
  if(!FORUM[f])return home();
  const ts=data().filter(t=>t.forum===f).sort((a,b)=>b.last.at-a.last.at);
  view.innerHTML=crumbs(' &raquo; '+FORUM[f])+
  '<table class="grid"><tr><th colspan="2">Subject</th><th class="hide">Author</th><th class="hide">Replies</th><th>Last Post</th></tr>'+
  (ts.map(t=>'<tr>'+folder+'<td><a href="#thread-'+esc(t.id)+'">'+esc(t.title)+'</a></td><td class="n hide">'+nm(t.by)+'</td><td class="n hide">'+Math.max(0,t.ps.length-1)+'</td><td class="last">'+lastCell(t.last)+'</td></tr>').join('')||'<tr><td colspan="5">No threads yet. Start the first one.</td></tr>')+'</table>'+
  (me()?'<form class="form" id="nt" action="#"><div><b>New Thread</b><br /><label for="tt">Subject</label><br /><input type="text" class="text" id="tt" size="50" maxlength="80" /><br /><label for="tb">Message</label><br /><textarea id="tb" rows="6" cols="60"></textarea><br /><input type="submit" value="Post Thread" /> <span class="err" id="e"></span></div></form>':needCard);
  if($('#nt'))$('#nt').onsubmit=ev=>{
    ev.preventDefault();
    const title=$('#tt').value.trim(),body=$('#tb').value.trim().slice(0,4000);
    if(!title||!body){$('#e').textContent='Add a subject and a message.';return}
    const btn=ev.target.querySelector('input[type=submit]');btn.disabled=true;
    addPost(f,null,title,body).then(r=>{if(r.error){$('#e').textContent=r.error;btn.disabled=false;return}go('thread-'+r.thread)});
  };
}

function thread(id){
  const t=data().filter(x=>x.id===id)[0];
  if(!t){view.innerHTML=crumbs('')+'<p>'+(SHARED&&!loaded?'Loading...':'That thread is not here.')+'</p>';return}
  view.innerHTML=crumbs(' &raquo; <a href="#forum-'+t.forum+'">'+FORUM[t.forum]+'</a> &raquo; '+esc(t.title))+
  '<table class="grid"><tr><th>Author</th><th>'+esc(t.title)+'</th></tr>'+t.ps.map(p=>
    '<tr><td class="poster"><b>'+nm(p.by)+'</b><img class="skin" src="'+skinSrc(member(p.by).skin)+'" alt="skin" /></td><td><div class="sm">Posted '+when(p.at)+'</div><div class="msg">'+esc(p.body).replace(/\n/g,'<br />')+'</div><div class="acts"><a href="#" id="q-'+p.id+'">Quote</a> '+(mine(p)?'<a href="#" id="d-'+p.id+'">Delete</a>':'')+'</div></td></tr>').join('')+'</table>'+
  (me()?'<form class="form" id="rf" action="#"><div><label for="rb"><b>Post a reply</b></label><br /><textarea id="rb" rows="6" cols="60"></textarea><br /><input type="submit" value="Post Reply" /> <span class="err" id="e"></span></div></form>':needCard);
  if($('#rb')&&quote){$('#rb').value=quote;quote=''}
  if($('#rf'))$('#rf').onsubmit=ev=>{
    ev.preventDefault();
    const body=$('#rb').value.trim().slice(0,4000);
    if(!body){$('#e').textContent='Write a message first.';return}
    const btn=ev.target.querySelector('input[type=submit]');btn.disabled=true;
    addPost(t.forum,id,'',body).then(r=>{btn.disabled=false;if(r.error){$('#e').textContent=r.error;return}$('#rb').value='';route()});
  };
  view.onclick=e=>{
    const a=e.target;if(!a.id||!/^[qd]-/.test(a.id))return;
    e.preventDefault();
    const pid=a.id.slice(2),p=all('posts')[pid];
    if(a.id.charAt(0)==='q'){
      if(!$('#rb'))return go('card');
      $('#rb').value+=member(p.by).name+' wrote:\n> '+p.body.slice(0,300).replace(/\n/g,'\n> ')+'\n\n';$('#rb').focus();return;
    }
    const first=t.ps[0].id===pid;
    if(!window.confirm(first?'Delete the whole thread?':'Delete this post?'))return;
    removePost(pid,t).then(r=>{if(r.error){note(r.error);return}if(first)go('forum-'+t.forum);else route()});
  };
}

function shrink(file,done,fail){
  if(!file||!/^image\/(png|jpe?g|gif|webp)$/.test(file.type))return fail('Choose a picture file, such as a PNG.');
  if(file.size>10e6)return fail('That picture is over 10 MB.');
  const u=URL.createObjectURL(file),im=new Image();
  im.onload=()=>{const c=document.createElement('canvas');c.width=c.height=96;const k=Math.min(96/im.width,96/im.height);c.getContext('2d').drawImage(im,(96-im.width*k)/2,(96-im.height*k)/2,im.width*k,im.height*k);URL.revokeObjectURL(u);done(c.toDataURL('image/png'))};
  im.onerror=()=>{URL.revokeObjectURL(u);fail('That picture could not be opened.')};
  im.src=u;
}

function card(){
  chosen=me()?me().skin:'';
  view.innerHTML=crumbs(' &raquo; My Card')+'<h3 id="cardhead">Member Card</h3><form class="form" id="cf" action="#"><div><label for="un"><b>Username</b> (your Zaplix name works too)</label><br /><input type="text" class="text" id="un" size="24" maxlength="20" /><p><b>Pick a skin</b></p>'+
  SKINS.map(k=>'<a href="#" class="pick" id="s-'+k+'"><img src="https://raw.githubusercontent.com/gggablobus8-eng/BRICKBURG-/main/images/skins/'+k+'.png" alt="'+k+'" /></a>').join('')+
  '<p><b>Or use your own picture.</b> For your Zaplix look, screenshot your avatar on <a href="https://zaplix.xyz/">zaplix.xyz</a> and choose it here.<br /><input type="file" id="file" accept="image/png,image/jpeg,image/gif,image/webp" /></p><p><img id="prev" class="skin" alt="Your chosen skin" /></p><input type="submit" value="Save my card" /> <span class="err" id="e"></span></div></form>';
  if(me())$('#un').value=me().name;
  const show=()=>{const c=chosen||kidFor($('#un').value);$('#prev').src=skinSrc(c);SKINS.forEach(k=>{$('#s-'+k).className='pick'+(c==='preset:'+k?' on':'')})};show();
  $('#un').oninput=show;
  view.onclick=e=>{const a=e.target.closest('.pick');if(a){e.preventDefault();chosen='preset:'+a.id.slice(2);show()}};
  $('#file').onchange=e=>shrink(e.target.files[0],u=>{chosen=u;$('#e').textContent='';show()},m=>{$('#e').textContent=m});
  $('#cf').onsubmit=ev=>{ev.preventDefault();const err=login($('#un').value,chosen);if(err){$('#e').textContent=err;return}who();go('home')};
}

function members(){
  const m=all('members'),P=all('posts');
  const latest={};Object.keys(P).sort((a,b)=>P[a].at-P[b].at).forEach(p=>{latest[member(P[p].by).name]=P[p].by});
  const keys=SHARED?Object.keys(latest).map(n=>latest[n]):Object.keys(m);
  view.innerHTML=crumbs(' &raquo; Members')+keys.map(k=>'<div class="memb"><img src="'+skinSrc(m[k].skin)+'" alt="skin" /><br /><b>'+esc(m[k].name)+'</b><div class="sm">'+Object.keys(P).filter(p=>SHARED?member(P[p].by).name===m[k].name:P[p].by===k).length+' posts</div></div>').join('');
}

function search(){
  $('#sq').value=query;
  const w=query.toLowerCase();
  const hits=w?data().filter(t=>t.title.toLowerCase().indexOf(w)>-1||t.ps.some(p=>p.body.toLowerCase().indexOf(w)>-1||member(p.by).name.toLowerCase().indexOf(w)>-1)):[];
  view.innerHTML=crumbs(' &raquo; Search')+(w?'<p>'+hits.length+' thread(s) matching "'+esc(query)+'"</p>'+hits.map(t=>'<p><a href="#thread-'+esc(t.id)+'">'+esc(t.title)+'</a> <span class="sm">in '+FORUM[t.forum]+'</span></p>').join(''):'<p>Type some words in the search box and press Search.</p>');
}

/* ---------- saving to files ---------- */
const MARK='### FORUM DATA (keep this line and the next one) ###';
function asText(plain){
  const out=['BRICKBURG FORUMS - ALL POSTS',''],keep={threads:{},posts:{},members:{}};
  data().filter(t=>t.ps.some(p=>p.id.indexOf('ex')!==0)).sort((a,b)=>a.at-b.at).forEach(t=>{
    out.push('=== '+t.title+'  ['+FORUM[t.forum]+'] ===');
    keep.threads[t.id]={forum:t.forum,title:t.title,by:t.by,at:t.at};
    t.ps.forEach(p=>{
      out.push('',member(p.by).name+' - '+new Date(p.at).toLocaleString('en-US'),p.body);
      keep.posts[p.id]={t:p.t,by:p.by,at:p.at,body:p.body};
      keep.members[p.by]={name:member(p.by).name,skin:member(p.by).skin};
    });
    out.push('');
  });
  if(!Object.keys(keep.posts).length)out.push('No posts yet.');
  if(!plain)out.push('',MARK,JSON.stringify(keep));
  return out.join('\n');
}
/* A small PDF writer: Courier, 85 letters a line, 55 lines a page. */
function asPdf(text){
  const lines=[];
  text.split('\n').forEach(l=>{
    l=l.replace(/[^\x20-\x7e\xa0-\xff]/g,'?');
    do{let n=l.length>85?l.lastIndexOf(' ',85):l.length;if(n<1)n=85;lines.push(l.slice(0,n));l=l.slice(n).replace(/^ /,'')}while(l);
  });
  const pages=[];for(let i=0;i<lines.length;i+=55)pages.push(lines.slice(i,i+55));
  const obj=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'];
  const kids=pages.map(pg=>{
    const body='BT /F1 10 Tf 13 TL 50 750 Td\n'+pg.map(l=>'('+l.replace(/[\\()]/g,'\\$&')+') Tj T*').join('\n')+'\nET';
    obj.push('<< /Length '+body.length+' >>\nstream\n'+body+'\nendstream');
    obj.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents '+obj.length+' 0 R >>');
    return obj.length+' 0 R';
  });
  obj[1]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+kids.length+' >>';
  let pdf='%PDF-1.4\n';
  const at=obj.map((o,i)=>{const here=pdf.length;pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n';return here});
  const xref=pdf.length;
  pdf+='xref\n0 '+(obj.length+1)+'\n0000000000 65535 f \n'+at.map(n=>('000000000'+n).slice(-10)+' 00000 n \n').join('')+
    'trailer\n<< /Size '+(obj.length+1)+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
  return Uint8Array.from(pdf,c=>c.charCodeAt(0));
}
function download(name,blob){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function loadPublished(){
  return fetch('posts.txt',{cache:'no-store'}).then(r=>r.ok?r.text():'').then(text=>{
    const i=text.lastIndexOf(MARK);if(i<0)return;
    const d=JSON.parse(text.slice(i+MARK.length).trim()),ok=id=>/^[a-z0-9]+$/i.test(id);
    Object.keys(d.members).forEach(k=>{if(ok(k))PUB.members[k]={name:String(d.members[k].name),skin:String(d.members[k].skin)}});
    Object.keys(d.threads).forEach(k=>{const t=d.threads[k];if(ok(k)&&Object.prototype.hasOwnProperty.call(FORUM,t.forum))PUB.threads[k]={forum:t.forum,title:String(t.title),by:t.by,at:Number(t.at)}});
    Object.keys(d.posts).forEach(k=>{const p=d.posts[k];if(ok(k)&&PUB.threads[p.t])PUB.posts[k]={t:p.t,by:p.by,at:Number(p.at),body:String(p.body)}});
    route();
  }).catch(()=>{});
}

/* ---------- hidden admin panel: nothing links here, open it with #backstage ---------- */
let pass='';
function backstage(){
  if(!SHARED){view.innerHTML=crumbs(' &raquo; Admin')+'<p>The admin panel needs the shared board. See README.txt.</p>';return}
  const box=()=>{view.innerHTML=crumbs(' &raquo; Admin')+'<form class="form" id="al" action="#"><div><label for="ap"><b>Admin password</b></label><br /><input type="password" class="text" id="ap" /> <input type="submit" value="Enter" /> <span class="err" id="e"></span></div></form>';
    $('#al').onsubmit=e=>{e.preventDefault();pass=$('#ap').value;run('list')}};
  const run=(action,id,text)=>rpc('bb_admin',{p_password:pass,p_action:action,p_id:id||null,p_text:text||null}).then(r=>{
    if(cur!=='backstage')return;
    if(r.error){pass='';box();$('#e').textContent=r.error;return}
    panel(r);pull();
  }).catch(()=>note(DOWN));
  const panel=r=>{
    const b=(a,id,label)=>'<input type="button" class="linkbtn" data-a="'+a+'" data-id="'+esc(id)+'" value="'+label+'" />';
    view.innerHTML=crumbs(' &raquo; Admin')+'<form class="form" id="as" action="#"><div><label for="an"><b>Notice shown on every page</b></label><br /><input type="text" class="text" id="an" size="50" maxlength="300" /><p><label><input type="checkbox" id="al2" /> Close posting</label></p><input type="submit" value="Save settings" /></div></form><p><b>Newest posts</b></p><table class="grid"><tr><th>Who</th><th>Post</th><th>Actions</th></tr>'+
      r.posts.map(p=>'<tr><td>'+esc(p.name)+'</td><td><b>'+esc(p.title)+'</b><div class="msg">'+esc(p.body)+'</div></td><td class="acts">'+b('delete_post',p.id,'Delete post')+b('delete_thread',p.t,'Delete thread')+b('ban',p.id,'Ban poster')+'</td></tr>').join('')+
      '</table><p><b>Banned</b></p>'+(r.bans.map(x=>'<div class="acts">'+esc(x.name)+b('unban',x.id,'Unban')+'</div>').join('')||'<p>Nobody.</p>')+'<p><input type="button" id="out2" value="Leave admin panel" /></p>';
    $('#an').value=r.notice;$('#al2').checked=r.locked;
    $('#as').onsubmit=e=>{e.preventDefault();run('settings',$('#al2').checked?'1':'0',$('#an').value)};
    $('#out2').onclick=()=>{pass='';go('home')};
    view.onclick=e=>{const a=e.target.getAttribute('data-a');if(a)run(a,e.target.getAttribute('data-id'))};
  };
  if(pass)run('list');else box();
}

function help(){
  view.innerHTML=crumbs(' &raquo; Help')+'<div class="form"><p><b>How do I join?</b><br />Type a name and press Login, or open My Card to pick a skin.</p><p><b>Who sees my posts?</b><br />'+(SHARED?'Everyone who visits this forum.':'Only you, in this browser. The shared board is not set up yet.')+'</p><p><b>Stay safe</b><br />Never type your Zaplix password into another site.</p></div>';
}

function who(){
  const el=$('#who');
  if(me()){
    el.innerHTML='<div class="center"><img class="mini" src="'+skinSrc(me().skin)+'" alt="Your skin" /></div><p>Welcome, <b>'+esc(me().name)+'</b></p><p><a href="#card">Change skin or name</a></p><input type="button" class="btn" id="out" value="Log out" />';
    $('#out').onclick=()=>{L.me=null;save();who();route()};
  }else{
    el.innerHTML='<form id="ql" action="#"><div><label for="qn">Character Name</label><br /><input type="text" class="text" id="qn" maxlength="20" /><br /><div class="center"><input type="submit" class="btn" value="Login" /></div><span class="err" id="qe"></span></div></form><p><a href="#card">Pick a skin or upload a PNG</a></p><span class="sm">No password needed</span>';
    $('#ql').onsubmit=e=>{e.preventDefault();const err=login($('#qn').value);if(err){$('#qe').textContent=err;return}who();route()};
  }
}

function route(){
  const h=cur||'home',i=h.indexOf('-'),a=i<0?h:h.slice(0,i),b=i<0?'':h.slice(i+1);
  view.onclick=null;
  if(a==='forum')forum(b);else if(a==='thread')thread(b);else if(a==='card')card();else if(a==='members')members();else if(a==='search')search();else if(a==='help')help();else if(a==='backstage')backstage();else home();
  $('#board').innerHTML=SHARED&&(S.notice||S.locked)?'<div class="note">'+(S.notice?'<b>Notice:</b> '+esc(S.notice):'')+(S.locked?' Posting is closed right now.':'')+'</div>':'';
}

$('#sf').onsubmit=e=>{e.preventDefault();query=$('#sq').value.trim();cur='search';go('search')};
window.onhashchange=()=>{cur=location.hash.slice(1);route()};
const tick=()=>{$('#clock').textContent=when(Date.now())};tick();setInterval(tick,30000);
who();route();
/* Fetch others' posts, then check again every 20 seconds, keeping whatever is being typed. */
function redraw(){
  if(cur==='card'||cur==='backstage')return;
  const ids=['tt','tb','rb'],kept=ids.map(i=>$('#'+i)?$('#'+i).value:null),a=document.activeElement,f=a&&a.id,at=a&&a.selectionStart;
  route();
  ids.forEach((i,n)=>{if(kept[n]!==null&&$('#'+i))$('#'+i).value=kept[n]});
  if(f&&ids.indexOf(f)>-1&&$('#'+f)){$('#'+f).focus();$('#'+f).setSelectionRange(at,at)}
}
if(!SHARED)loadPublished();
if(SHARED){pull().then(()=>redraw());setInterval(()=>{if(!document.hidden)pull().then(c=>{if(c)redraw()})},20000)}
})();
