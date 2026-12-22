'use strict'
const endpoint='https://maxhuyzsiifplqsigxxv.supabase.co',key='sb_publishable_D883xRTC7G5iOsB9i_wzSA_ythjoobx'
let mailReady=false;
let token=sessionStorage.innerToken||'',me,people=[],companies=[],tasks=[],entries=[],scope='',page='Home',filter='Open',factor='',previewURL='',busy=false

const bar=(a,b='')=>'<div class=bar><h2>'+a+'</h2>'+b+'</div>',card=t=>'<section class=card>'+t+'</section>',row=(t,s,b='',m='')=>'<div class=row>'+m+'<div><b dir=auto>'+esc(t)+'</b><small dir=auto>'+esc(s)+'</small></div>'+b+'</div>',brand='<div class="brand flex"><span class=logo></span>INNER</div>',blank=t=>'<p class=hint>'+esc(t)+'</p>'
const wave='<svg class=wave viewBox="0 0 740 260" preserveAspectRatio="none"><g stroke="#f8d6e2" opacity=".37" stroke-width=".85" fill="none">'+Array.from({length:56},(_,i)=>'<path d="M0 '+(200+i*2)+' C180 '+(190-i*3)+' 210 '+(320-i*2)+' 375 '+(121+i*1.6)+' S550 '+(30+i*3)+' 740 '+(115-i*2)+'"/>').join('')+'</g></svg>'
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Cairo'}).format(new Date()),owner=()=>me?.role==='owner',member=()=>me?.role==='member',comp=id=>companies.find(c=>c.id===id),person=id=>people.find(p=>p.id===id),visible=x=>!scope||x.company===scope,paused=p=>!p.active||p.lead&&!person(p.lead)?.active
const opts=(a,n)=>a.map(x=>'<option value="'+esc(x.id)+'" '+(n===x.id?'selected':'')+'>'+esc(x.name)+'</option>').join(''),choose=(l,n,a,v)=>'<label>'+l+'<select name="'+n+'" required>'+opts(a,v)+'</select></label>'
function theme(){document.body.classList.toggle('dark',localStorage.innerTheme==='Dark'||localStorage.innerTheme!=='Light'&&matchMedia('(prefers-color-scheme:dark)').matches)}
theme();matchMedia('(prefers-color-scheme:dark)').onchange=theme
async function api(path,body,method=body?'POST':'GET',file=false){
 const headers={apikey:key};if(token)headers.Authorization='Bearer '+token
 if(body)headers['Content-Type']=file?'application/octet-stream':'application/json'
 const r=await fetch(endpoint+path,{method,headers,body:body?(file?body:JSON.stringify(body)):undefined,cache:'no-store'})
 if(file&&method==='GET'&&r.ok)return r.blob()
 const data=await r.text();let j;try{j=JSON.parse(data)}catch{j={}}
 if(!r.ok){if(r.status===401&&token&&!path.startsWith('/auth/v1/factors'))clearSession();throw Error(j.code==='23505'?'That email or name already exists.':j.msg||j.error_description||j.message||'Request failed. Please try again.')}
 return j
}
const rest=(table,body,q='')=>api('/rest/v1/inner_'+table+q,body,q&&body?'PATCH':undefined)
function clearSession(){invitation='';token='';sessionStorage.removeItem('innerToken');people=[];tasks=[];entries=[];companies=[];me=null;scope='';page='Home';$('modal').close();login()}
async function logout(){try{await api('/auth/v1/logout?scope=local',{})}catch{}clearSession()}
const fragment=new URLSearchParams(location.hash.slice(1))
let invitation=fragment.get('invite')||''
if(location.hash)history.replaceState(null,'',location.pathname)
function login(note='',mode=invitation?'accept':'team'){
 token='';sessionStorage.removeItem('innerToken')
 let join=mode==='accept',isOwner=mode==='owner'
 $('root').innerHTML='<div class=signin><section class=intro>'+brand+wave+'<div><small>PRIVATE WORKSPACE</small><h1 style="margin-top:16px">Your team.<br>Your priorities.</h1></div></section><section class=access><h1>'+(join?'Set your password':isOwner?'Owner sign in':'Welcome back')+'</h1><p class=hint>'+(join?'Enter the email that received the invitation. Choose a password of at least 10 characters.':isOwner?'Use your existing owner email and password.':'Sign in with your team email and password.')+'</p><form class=stack id=auth><label>Email<input type=email name=email required autocomplete=username maxlength=254></label><label>'+(join?'New password':'Password')+'<input type=password name=password required autocomplete='+(join?'new-password minlength=10':'current-password')+'></label>'+(join?'<label>Confirm password<input type=password name=repeat required autocomplete=new-password></label>':'')+'<button class=primary>'+(join?'Activate account':'Sign in')+'</button><span id=error role=status>'+esc(note)+'</span></form><div class=flex>'+btn(isOwner||join?'Team sign in':'Owner sign in',isOwner||join?"login('','team')":"login('','owner')")+'</div><small>Invitation only · Contact your owner for help.</small></section></div>'
 $('auth').onsubmit=async e=>{
 e.preventDefault()
 let f=e.target,b=f.querySelector('button'),data=Object.fromEntries(new FormData(f))
 data.email=data.email.trim().toLowerCase()
 b.disabled=true
 try{
 if(join&&data.password!==data.repeat)throw Error('Passwords do not match.')
 if(join&&new TextEncoder().encode(data.password).length>72)throw Error('Use a password of 72 bytes or fewer.')
 delete data.repeat
 let auth=isOwner?await api('/auth/v1/token?grant_type=password',data):await api('/functions/v1/inner-access',{...data,action:join?'accept':'login',code:join?invitation:undefined})
 if(join){invitation='';login('Account activated. Sign in with your new password.','team');$('auth').elements.email.value=data.email;return}
 if(!auth.access_token)throw Error('Could not sign in.')
 token=auth.access_token;await start()
 }catch(e){if($('error')){$('error').className='alert';$('error').textContent=e.message}}
 finally{b.disabled=false}}
}
async function start(){try{
 let user=await api('/auth/v1/user'),verified=user.factors?.find(x=>x.status==='verified'&&x.factor_type==='totp')
 factor=verified?.id||'';if(verified&&!sessionStorage.innerToken){challenge(verified.id);return}
 await sync();sessionStorage.innerToken=token
 }catch(e){clearSession();login(e.message)}}
function challenge(id,qr=''){pop('Two-step verification',(qr?'<p class=hint>Scan with your authenticator, then enter its code.</p><img width=200 alt="Authenticator QR" src="'+esc(qr)+'">':'')+'<form id=mfa class=stack><label>Six-digit code<input required name=code inputmode=numeric pattern="[0-9]{6}"></label><button class=primary>Verify</button><span id=warning class=alert></span></form>')
 $('mfa').onsubmit=async e=>{e.preventDefault();try{let c=await api('/auth/v1/factors/'+id+'/challenge',{}),r=await api('/auth/v1/factors/'+id+'/verify',{challenge_id:c.id,code:e.target.code.value});token=r.access_token;sessionStorage.innerToken=token;$('modal').close();await start()}catch(e){if($('warning'))$('warning').textContent=e.message}}}
async function enroll(){try{let f=await api('/auth/v1/factors',{factor_type:'totp',friendly_name:'INNER '+Date.now(),issuer:'INNER'});challenge(f.id,f.totp.qr_code)}catch(e){pop('Authenticator',esc(e.message))}}
async function sync(){let id=await api('/rest/v1/rpc/inner_connect',{});if(!id){clearSession();throw Error('No active INNER invitation for this account.')}
 let data=await Promise.all(['people?order=name','companies?order=name','tasks?order=due','entries?order=created.desc'].map(x=>rest(x)))
 if(!token)return;[people,companies,tasks,entries]=data;me=person(id);if(!me){clearSession();return}if(!owner())scope=me.company;mailReady=owner()&&await api('/rest/v1/rpc/inner_mail_ready',{});if(token&&me)render()}
async function refresh(){try{await sync()}catch(e){pop('Refresh failed',esc(e.message))}}
function go(p,s=scope){page=p;scope=s;filter='Open';$('modal').close();render();scrollTo(0,0)}
function form(title,html,run,action='Save'){pop(title,'<form id=edit class=stack>'+html+'<button class=primary>'+action+'</button><span id=warning class=alert role=alert></span></form>');$('edit').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;let f=e.target,b=f.querySelector('.primary');b.disabled=true;try{await run(Object.fromEntries(new FormData(f)));$('modal').close();await refresh()}catch(e){if($('warning'))$('warning').textContent=e.message}finally{busy=false;b.disabled=false}}}
function newTeam(role){let leads=people.filter(p=>p.role==='manager'&&p.active&&visible(p)).map(p=>({...p,name:comp(p.company).name+' · '+p.name}))
 if(role==='member'&&!leads.length){pop('Add member',blank('Add a manager to this company first.')+btn('Add manager',"newTeam('manager')",'primary'));return}
 form('Add '+role,field('Full name','name')+field('Email','email','email')+(role==='manager'?choose('Company','company',companies,scope):choose('Reports to','lead',leads))+blank(mailReady?'INNER will email this person a one-time link within a few minutes. Check the email before saving.':'Automatic email is not connected yet. Save first, then open Manage to prepare a manual invitation.'),f=>rest('people',{...f,name:f.name.trim(),email:f.email.trim().toLowerCase(),role,company:f.company||person(f.lead).company}),mailReady?'Add and send invitation':'Save')}
function teamDetail(id){
 let p=person(id)
 if(mailReady&&p.active&&!p.account&&!paused(p))return mailDialog(p)
 pop(esc(p.name),row(p.email,comp(p.company).name+' · '+p.role)+(!paused(p)&&!p.account?'<div class=stack><p class=hint>Prepare an invitation, then send it from your email app. A new link replaces the previous one and expires in 48 hours.</p>'+btn('Prepare email invitation',"prepareInvite('"+id+"')",'primary')+btn('Revoke invitation',"prepareInvite('"+id+"',true)",'')+'</div>':'')+'<br>'+btn(p.active?'Pause access':'Restore access',"activePerson('"+id+"')",''))
}
async function prepareInvite(id,cancel=false){
 if(busy||!owner())return
 let p=person(id)
 busy=true
 try{
 const code=await api('/rest/v1/rpc/inner_invite',{target:id,cancel})
 if(cancel){pop('Invitation revoked',blank('The previous link can no longer be used.'));return}
 if(!/^[a-f0-9]{64}$/.test(code))throw Error('Invitation could not be created.')
 let link=location.origin+location.pathname+'#invite='+code
 let body='Hi '+p.name+',\n\nYou are invited to join '+comp(p.company).name+' on INNER as a '+p.role+'. Open this link and enter '+p.email+' to set your password. No ChatGPT account is needed.\n\n'+link+'\n\nThis personal link expires in 48 hours and works once. Please do not forward it.\n\n'+me.name
 let mail='mailto:'+encodeURIComponent(p.email)+'?subject='+encodeURIComponent('Your INNER invitation')+'&body='+encodeURIComponent(body)
 pop('Invitation ready','<div class=stack>'+blank('Send this only to '+p.email+'. Nothing has been sent yet.')+'<a class=mail href="'+esc(mail)+'">Open email draft</a><textarea readonly rows=7 id=invText>'+esc(body)+'</textarea>'+btn('Copy email text','copyInvite()','')+'<small id=copyStatus></small></div>')
 }catch(e){pop('Invitation unavailable',esc(e.message))}finally{busy=false}
}
async function copyInvite(){let i=$('invText');i.select();try{await navigator.clipboard.writeText(i.value);$('copyStatus').textContent='Copied'}catch{$('copyStatus').textContent='Copy the selected text and paste it into your email.'}}
async function activePerson(id){try{await rest('people',{active:!person(id).active},'?id=eq.'+id);$('modal').close();await refresh()}catch(e){pop('Access',esc(e.message))}}
function team(){let list=people.filter(p=>visible(p)&&p.role==='manager')
 function line(p){return row(p.name,comp(p.company).name+' · '+(paused(p)?'Paused':p.account?'Active':mailStatus(p)),owner()?btn('Manage',"teamDetail('"+p.id+"')",''):'','<span class=avatar>'+esc(p.name[0])+'</span>')}
 return (owner()?'<div class=wrap>'+btn('Add manager',"newTeam('manager')",'primary',12)+btn('Add member',"newTeam('member')",'',12)+'</div>':'')+(list.map(p=>card(line(p)+'<br><small>MEMBERS</small>'+(people.filter(x=>x.lead===p.id).map(line).join('')||blank('No members assigned.')))).join('')||card(blank('Add a manager to start assigning tasks.')))}
function addTask(){let a=people.filter(p=>visible(p)&&p.role!=='owner'&&!paused(p)).map(p=>({...p,name:p.name+' · '+p.role+' · '+comp(p.company).name}))
 if(!a.length){go('Team');return newTeam('manager')}
 form('Assign task',field('Task','title')+choose('Assign to','person',a)+field('First deadline · Cairo','due','date',today())+'<label style="display:block"><input type=checkbox name=daily> Repeat on company working days</label>',f=>rest('tasks',{...f,title:f.title.trim(),daily:!!f.daily,company:person(f.person).company}))}
async function done(id){try{await rest('tasks',{done:!tasks.find(t=>t.id===id).done},'?id=eq.'+id);await refresh()}catch(e){pop('Task',esc(e.message))}}
function taskRows(a){return a.map(t=>row(t.title,person(t.person)?.name+' · '+t.due+(t.daily||t.origin?' · Daily':''),'<span class="pill '+(!t.done&&t.due<today()?'red':'')+'">'+(t.done?'Done':t.due<today()?'Overdue':'Open')+'</span>'+(owner()&&t.daily?btn('Stop repeat',"stopDaily('"+t.id+"')"):'')+(owner()||me.id===t.person?btn(t.done?'Reopen':'Complete',"done('"+t.id+"')",''):''))).join('')||blank('No tasks in this view.')}
function stopDaily(id){form('Stop repeating',blank('Existing tasks stay in history. No new daily tasks will be created.'),()=>rest('tasks',{daily:false},'?id=eq.'+id),'Stop repeat')}
function tasksPage(){return '<div class=wrap>'+['Open','Today','Overdue','Done','All','Daily'].map(v=>btn(v,"filter='"+v+"';render()",filter===v?'primary':'')).join('')+'</div>'+card(taskRows(tasks.filter(t=>visible(t)&&({Open:!t.done,Today:t.due===today(),Overdue:!t.done&&t.due<today(),Done:t.done,All:true,Daily:t.daily})[filter])))}

function companyLogo(c){return c?.logo?.startsWith('data:image/jpeg;base64,')?'<img class="mark mono" alt="" src="'+esc(c.logo)+'">':'<span class=mark>'+esc(c?.name[0])+'</span>'}
function addCompany(){form('Add company',field('Name','name'),f=>rest('companies',{name:f.name.trim()}))}
function companySettings(id){let c=comp(id);form(esc(c.name),companyLogo(c)+'<label>Company logo<input name=photo type=file accept="image/*"></label><small>Working days · Cairo</small><div class=wrap>'+days.map((d,i)=>'<label style="display:block"><input type=checkbox name=d'+i+' '+(c.days.includes((i+6)%7)?'checked':'')+'> '+d+'</label>').join('')+'</div>',async f=>{let data={days:days.flatMap((_,i)=>f['d'+i]?[(i+6)%7]:[])};if(!data.days.length)throw Error('Select at least one day.');if(f.photo.size)data.logo=await logoData(f.photo);await rest('companies',data,'?id=eq.'+id)})}
function upload(kind=page){
 let priv=kind==='My workspace'
 form(kind,(priv?'':choose('Company','company',companies,scope))+field(kind==='Messages'?'Subject':'Title','title')+'<label>Details<textarea dir=auto rows=4 name=details></textarea></label><label class=flex>'+ic(18)+'Photo or file · 15 MB max<input type=file name=upload></label>',async f=>{
 let data={kind,company:priv?null:f.company,title:f.title.trim(),details:f.details}
 if(!data.title)throw Error('Enter a title.')
 if(f.upload.size){if(f.upload.size>15728640)throw Error('Choose a file smaller than 15 MB.');data.object_key=me.id+'/'+crypto.randomUUID();data.filename=f.upload.name;await api('/storage/v1/object/inner-files/'+data.object_key,f.upload,'POST',true)}
 await rest('entries',data)
 })}
async function download(id){let e=entries.find(x=>x.id===id);try{let blob=await api('/storage/v1/object/authenticated/inner-files/'+e.object_key,null,'GET',true);let ext=e.filename.split('.').pop().toLowerCase(),mime=({jpg:'jpeg',jpeg:'jpeg',png:'png',webp:'webp',gif:'gif'})[ext]
 let u=URL.createObjectURL(blob.slice(0,blob.size,typeof mime==='string'?'image/'+mime:'application/octet-stream'))
 pop('Attachment',(typeof mime==='string'?'<img alt="Preview" style="width:100%" src="'+u+'">':'')+'<a style="color:inherit" download="'+esc(e.filename)+'" href="'+u+'">'+esc(e.filename)+'</a>');$('modal').addEventListener('close',()=>URL.revokeObjectURL(u),{once:true})}catch(e){pop('Attachment',esc(e.message))}}
function records(kind){let a=entries.filter(x=>x.kind===kind&&(kind==='My workspace'||visible(x)))
 return card(bar(esc(kind),btn('Add',"upload('"+kind+"')",'',18))+(a.map(x=>'<div style="border-top:1px solid var(--line);padding:12px 0;overflow-wrap:anywhere"><small>'+esc([comp(x.company)?.name,person(x.author)?.name||'Owner',new Date(x.created).toLocaleString('en-GB',{timeZone:'Africa/Cairo'})].filter(Boolean).join(' · '))+'</small><h3 dir=auto>'+esc(x.title)+'</h3><p dir=auto style="white-space:pre-wrap">'+esc(x.details)+'</p>'+(x.filename?btn(esc(x.filename),"download('"+x.id+"')",'',18):'')+'</div>').join('')||blank('No entries yet.')))}
function companyCards(){return bar('Companies',btn('Add company','addCompany()','plain',12))+'<div class=grid>'+companies.map(c=>{let a=tasks.filter(t=>t.company===c.id),n=a.filter(x=>x.done).length
 return btn('<div class=bar><div class=flex>'+companyLogo(c)+'<h3>'+esc(c.name)+'</h3></div><span class=pill>'+people.filter(p=>p.company===c.id&&p.active).length+' people</span></div><small>'+n+' of '+a.length+' tasks completed</small><div class=track><div style="width:'+(a.length?n*100/a.length:0)+'%"></div></div><small>'+a.filter(x=>!x.done&&x.due<today()).length+' overdue</small>',"go('Home','"+c.id+"')",'card company')}).join('')+'</div>'}
function home(){let a=tasks.filter(visible).filter(t=>!t.done),c=comp(scope),hour=+new Date().toLocaleString('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit'}),greet=hour<12?'Good morning':hour<18?'Good afternoon':'Good evening'
 return '<div class=hero>'+wave+'<div><small>'+new Date().toLocaleDateString('en-GB',{timeZone:'Africa/Cairo',dateStyle:'full'})+' · Cairo</small><h1>'+(c&&!member()?esc(c.name):greet+', '+esc(me.name.split(' ')[0])+'.')+'</h1><div class=stats>'+[['Open tasks',a.length],['Due today',a.filter(x=>x.due===today()).length],['Overdue',a.filter(x=>x.due<today()).length]].map(([l,n])=>'<div><small>'+l+'</small><b>'+n+'</b></div>').join('')+'</div></div></div>'+(!scope?companyCards():'')+card(bar('Next deadlines',btn('All tasks',"go('Tasks')"))+taskRows(a.slice(0,6)))+(c&&!member()?'<br>'+bar('Company records')+'<div class=wrap>'+modules().map(v=>btn(v,"go('"+v+"')",'')).join('')+'</div>':'')}
function modules(){let n=comp(scope)?.workspace_type;return n==='operations'?mods[0]:n==='agency'?mods[1]:[]}
function settings(){return card(bar('Appearance')+'<div class=wrap>'+['Light','Dark','System'].map(v=>btn(v,"localStorage.innerTheme='"+v+"';theme();render()",(localStorage.innerTheme||'System')===v?'primary':'')).join('')+'</div>')+card(bar('Account')+row(me.name,me.email)+(factor?blank('Authenticator enabled'):btn('Set up authenticator','enroll()',''))+'<br>'+btn('Sign out','logout()','red'))+(owner()?card(bar('Company settings')+companies.map(c=>row(c.name,'Logo and working days',btn('Edit',"companySettings('"+c.id+"')",''),companyLogo(c))).join('')):'')}
function menu(){let a=['Home','Tasks'];if(!member()){a.push('Team','Messages','Requests');if(comp(scope)?.workspace_type!=='requests')a.push('Targets','Reports','Meetings');if(owner())a.push('My workspace')}return [...a,'Settings']}
function render(){if(!me)return
 let pages=menu(),icons={Home:0,Tasks:2,Team:5,Messages:4,Requests:1,Targets:6,Reports:8,Meetings:9,'My workspace':10,Settings:11}
 let link=v=>btn(v,"go('"+v+"')",v===page?'active':'',icons[v])
 $('root').innerHTML='<aside id=side>'+brand+pages.map(link).join('')+(owner()?'<small>COMPANIES</small>'+companies.map(c=>btn(companyLogo(c)+esc(c.name),"go('Home','"+c.id+"')",scope===c.id?'active':'')).join('')+btn('Add company','addCompany()','plain',12):'')+'<div class=end>'+btn('Sign out','logout()')+'</div></aside><main><header><div class=flex>'+btn('Menu',"$('side').classList.toggle('show')",'mobile plain',15)+(owner()?'<select aria-label="Company" onchange="go(\'Home\',this.value)"><option value="">All companies</option>'+opts(companies,scope)+'</select>':'<b>'+esc(comp(scope)?.name)+'</b>')+'</div><div class=flex>'+btn('Refresh','refresh()')+btn(esc(me.name[0]),"go('Settings')",'avatar')+'</div></header><article id=app>'+bar(page==='Home'?'Overview':esc(page),owner()&&['Home','Tasks'].includes(page)?btn('Task','addTask()','primary',12):'')+({Home:home,Team:team,Tasks:tasksPage,Settings:settings}[page]||(()=>records(page)))()+'<br><small>INNER · '+esc(me.role)+' · Cairo time</small></article></main><nav>'+['Home','Tasks',...(member()?['Settings']:['Messages'])].map(link).join('')+btn('More',"$('side').classList.toggle('show')",'',15)+'</nav>'
}
document.addEventListener('click',e=>{if(!e.target.closest('aside,nav,header'))$('side')?.classList.remove('show')})
if(invitation)login();else if(token)start();else login()


function mailStatus(p){
 if(!mailReady||!p.mail_status)return 'Pending activation'
 if(p.mail_status==='Sent'&&Date.now()-Date.parse(p.mail_updated)>48*3600000)return 'Link expired'
 return ({Queued:'Email queued',Sending:'Sending email',Sent:'Email sent · Awaiting activation',Failed:'Email failed',Revoked:'Link revoked',Unconfirmed:'Delivery unconfirmed'})[p.mail_status]||'Pending activation'
}
function mailDialog(p){
 const id=p.id
 pop(esc(p.name),row(p.email,mailStatus(p))+'<div class=stack>'+blank('A fresh invitation replaces the last link. The new link is valid for 48 hours and can be used once.')+btn(p.mail_status?'Resend invitation':'Send invitation',"queueMail('"+id+"',false)",'primary')+btn('Revoke invitation',"queueMail('"+id+"',true)",'')+btn('Pause access',"activePerson('"+id+"')",'red')+'</div>')
}
async function queueMail(target,cancel){
 if(busy||!owner())return
 busy=true
 try{
 await api('/rest/v1/rpc/inner_queue_mail',{target,cancel})
 await sync()
 pop(cancel?'Invitation revoked':'Email queued',blank(cancel?'The link is no longer valid.':'INNER will send this invitation automatically. Refresh Team to check its status.'))
 }catch(e){pop('Invitation unavailable',esc(e.message))}finally{busy=false}
}
