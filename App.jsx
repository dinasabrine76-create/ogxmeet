import React,{useEffect,useMemo,useRef,useState} from 'react';
import {io} from 'socket.io-client';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import {ResponsiveContainer,BarChart,Bar,LineChart,Line,PieChart,Pie,Cell,CartesianGrid,XAxis,YAxis,Tooltip,Legend,ScatterChart,Scatter,AreaChart,Area} from 'recharts';
import {Video,VideoOff,Mic,MicOff,MonitorUp,PhoneOff,Users,ChartNoAxesCombined,LayoutDashboard,Upload,Plus,ArrowRight,Copy,MessageCircle,Send,Settings,Grid2X2,Armchair,PanelRightClose,Download,Filter,Search,ChevronDown,Activity,ShieldCheck,Command,Play,Check} from 'lucide-react';

const API=import.meta.env.VITE_API_URL||'';
const COLORS=['#8b7cff','#27c7a5','#f4b860','#ef7895','#59a6ff','#b8d66b'];
const sample=[{month:'Jan',revenue:12000,orders:180,region:'North'},{month:'Feb',revenue:15500,orders:220,region:'South'},{month:'Mar',revenue:13800,orders:205,region:'East'},{month:'Apr',revenue:19400,orders:280,region:'North'},{month:'May',revenue:22100,orders:315,region:'West'},{month:'Jun',revenue:24800,orders:360,region:'South'}];
const money=n=>new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(n||0);
function App(){
const [page,setPage]=useState('home'),
[roomId,setRoomId]=useState(new URLSearchParams(location.search).get('room')||''),
[name,setName]=useState(localStorage.getItem('ogxmeet-name')||''),
[joinCode,setJoinCode]=useState(''),
[notice,setNotice]=useState(''); const [data,setData]=useState(sample),[columns,setColumns]=useState(['month','revenue','orders','region']),[xKey,setXKey]=useState('month'),[yKey,setYKey]=useState('revenue'),[chart,setChart]=useState('bar'),[title,setTitle]=useState('Revenue overview'),[filter,setFilter]=useState(''),[palette,setPalette]=useState(0);
 const [camera,setCamera]=useState(false),[mic,setMic]=useState(false),[screen,setScreen]=useState(false),[layout,setLayout]=useState('grid'),[people,setPeople]=useState([]),[messages,setMessages]=useState([]),[chat,setChat]=useState(''),[showChat,setShowChat]=useState(false),[connected,setConnected]=useState(false);
 const socket=useRef(null),localVideo=useRef(null),localStream=useRef(null),screenStream=useRef(null),remoteVideos=useRef({}),pcs=useRef({}),iceRef=useRef([{urls:'stun:stun.l.google.com:19302'}]);
 const filtered=useMemo(()=>data.filter(r=>!filter||Object.values(r).some(v=>String(v).toLowerCase().includes(filter.toLowerCase()))),[data,filter]);
 const numeric=columns.filter(c=>data.some(r=>typeof r[c]==='number'));const labels=columns.filter(c=>!numeric.includes(c));
 useEffect(()=>{if(!columns.includes(xKey))setXKey(columns[0]||'');if(!numeric.includes(yKey)&&numeric[0])setYKey(numeric[0]);},[columns.join(','),numeric.join(',')]);
async function createRoom() {
  const participantName = askForName();
  if (!participantName) return;

  try {
    const r = await fetch(`${API}/api/rooms`, {method:'POST'});
    const j = await r.json();

    setRoomId(j.roomId);
    setPage('meeting');
    history.pushState({}, '', `?room=${j.roomId}`);
  } catch {
    const id = Math.random().toString(36).slice(2,10).toUpperCase();

    setRoomId(id);
    setPage('meeting');
    history.pushState({}, '', `?room=${id}`);

    setNotice('Local demo room created. Start the signaling server for multi-user calls.');
  }
}
async function copyInviteLink() {
  if (!roomId) {
    setNotice('Please create or join a meeting first.');
    return;
  }

  const link = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomId)}`;

  try {
    await navigator.clipboard.writeText(link);
    setNotice('Invite link copied successfully!');
  } catch (error) {
    setNotice('Copy failed. Please copy this link manually: ' + link);
  }
}
function askForName() {
  let currentName = name.trim();

  if (!currentName) {
    currentName = window.prompt('Enter your name:')?.trim() || '';
  }

  if (!currentName) {
    setNotice('Please enter your name before joining.');
    return '';
  }

  currentName = currentName.slice(0, 40);
  setName(currentName);
  localStorage.setItem('ogxmeet-name', currentName);

  return currentName;
}
function joinRoom() {
  const participantName = askForName();
  if (!participantName) return;

  const id = (joinCode || roomId).trim().toUpperCase();

  if (!id) {
    setNotice('Please enter a meeting code.');
    return;
  }

  setRoomId(id);
  setPage('meeting');
  history.pushState({}, '', `?room=${id}`);
} async function startMedia(){try{const stream=await navigator.mediaDevices.getUserMedia({video:true,audio:true});localStream.current=stream;if(localVideo.current)localVideo.current.srcObject=stream;
   Object.values(pcs.current).forEach(pc=>stream.getTracks().forEach(track=>{if(!pc.getSenders().some(sender=>sender.track?.kind===track.kind))pc.addTrack(track,stream);}));
   setCamera(true);setMic(true);setNotice('Camera and microphone are active.');}catch(e){setNotice('Camera/microphone permission was not granted. Check browser permissions and HTTPS/localhost.');}}
 function stopMedia(){localStream.current?.getTracks().forEach(t=>t.stop());localStream.current=null;setCamera(false);setMic(false);}
 async function addPeer(id,initiator){if(pcs.current[id])return pcs.current[id];const pc=new RTCPeerConnection({iceServers:iceRef.current});pcs.current[id]=pc;
  localStream.current?.getTracks().forEach(t=>pc.addTrack(t,localStream.current));
  pc.ontrack=e=>{const s=e.streams[0];setPeople(p=>p.map(x=>x.id===id?{...x,stream:s}:x));};
  pc.onicecandidate=e=>{if(e.candidate)socket.current?.emit('webrtc-ice',{to:id,candidate:e.candidate});};
  pc.onconnectionstatechange=()=>{if(['failed','closed','disconnected'].includes(pc.connectionState))setPeople(p=>p.map(x=>x.id===id?{...x,status:pc.connectionState}:x));};
  if(initiator){const offer=await pc.createOffer();await pc.setLocalDescription(offer);socket.current.emit('webrtc-offer',{to:id,offer});}return pc;
 }
 useEffect(()=>{if(page!=='meeting'||!roomId)return;let cancelled=false,s=null;
 (async()=>{try{const r=await fetch(`${API}/api/ice`);if(r.ok){const j=await r.json();if(Array.isArray(j.iceServers)&&j.iceServers.length)iceRef.current=j.iceServers;}}catch{}
  if(cancelled)return;s=io(API||undefined);socket.current=s;
  s.on('connect',()=>{setConnected(true);s.emit('join-room',{roomId,name});});s.on('disconnect',()=>setConnected(false));
  s.on('room-peers',async peers=>{setPeople(peers.map(p=>({...p,status:'connecting'})));for(const p of peers)await addPeer(p.id,true);});
  s.on('peer-joined',p=>setPeople(old=>old.some(x=>x.id===p.id)?old:[...old,{...p,status:'joining'}]));
  s.on('webrtc-offer',async({from,offer,name:n})=>{const pc=await addPeer(from,false);await pc.setRemoteDescription(new RTCSessionDescription(offer));const answer=await pc.createAnswer();await pc.setLocalDescription(answer);s.emit('webrtc-answer',{to:from,answer});setPeople(p=>p.map(x=>x.id===from?{...x,name:n,status:'connected'}:x));});
  s.on('webrtc-answer',async({from,answer})=>{await pcs.current[from]?.setRemoteDescription(new RTCSessionDescription(answer));setPeople(p=>p.map(x=>x.id===from?{...x,status:'connected'}:x));});
  s.on('webrtc-ice',async({from,candidate})=>{try{await pcs.current[from]?.addIceCandidate(new RTCIceCandidate(candidate));}catch{}});
  s.on('participants-updated', participants => {
  setPeople(old =>
    participants
      .filter(p => p.id !== s.id)
      .map(p => {
        const previous = old.find(x => x.id === p.id);

        return {
          ...p,
          stream: previous?.stream,
          status: previous?.status || 'joining'
        };
      })
  );
});
  s.on('peer-left',({id})=>{pcs.current[id]?.close();delete pcs.current[id];setPeople(p=>p.filter(x=>x.id!==id));});
  s.on('chat-message',m=>setMessages(p=>[...p,m]));s.on('dashboard-sync',d=>{if(d?.data)setData(d.data);});
 })();
  return()=>{cancelled=true;s?.disconnect();Object.values(pcs.current).forEach(p=>p.close());pcs.current={};stopMedia();screenStream.current?.getTracks().forEach(t=>t.stop());};
 },[page,roomId]);
 useEffect(()=>{if(localVideo.current&&localStream.current)localVideo.current.srcObject=localStream.current;},[page,roomId,name]);
 async function toggleMic(){if(!localStream.current){await startMedia();return;}const next=!mic;localStream.current.getAudioTracks().forEach(t=>t.enabled=next);setMic(next);}
 async function toggleCamera(){if(!localStream.current){await startMedia();return;}const next=!camera;localStream.current.getVideoTracks().forEach(t=>t.enabled=next);setCamera(next);}
 async function shareScreen(){if(screen){screenStream.current?.getTracks().forEach(t=>t.stop());screenStream.current=null;setScreen(false);return;}try{const s=await navigator.mediaDevices.getDisplayMedia({video:true});screenStream.current=s;const track=s.getVideoTracks()[0];Object.values(pcs.current).forEach(pc=>{const sender=pc.getSenders().find(x=>x.track?.kind==='video');if(sender)sender.replaceTrack(track);});s.getVideoTracks()[0].onended=()=>setScreen(false);setScreen(true);}catch{setNotice('Screen sharing was cancelled or unavailable.');}}
 function sendMessage(){if(!chat.trim())return;socket.current?.emit('chat-message',{text:chat});setChat('');}
 async function importFile(file){if(!file)return;const ext=file.name.split('.').pop().toLowerCase();try{let rows;if(ext==='csv'){rows=await new Promise((resolve,reject)=>Papa.parse(file,{header:true,dynamicTyping:true,skipEmptyLines:true,complete:r=>resolve(r.data),error:reject}));}else if(ext==='json'){rows=JSON.parse(await file.text());}else{const wb=XLSX.read(await file.arrayBuffer(),{type:'array'});rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:null});}if(!Array.isArray(rows)||!rows.length)throw Error();setData(rows);const cols=Object.keys(rows[0]);setColumns(cols);setXKey(cols[0]);const num=cols.find(c=>rows.some(r=>typeof r[c]==='number'));if(num)setYKey(num);setNotice(`Imported ${rows.length} rows successfully.`);}catch{setNotice('Could not read this file. Use a valid CSV, Excel or JSON table.');}}
 function exportCsv(){const csv=Papa.unparse(filtered);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='ogxmeet-data.csv';a.click();URL.revokeObjectURL(a.href);}
 const chartData=filtered.slice(0,300).map(r=>({...r,[xKey]:String(r[xKey]??'')}));
 const chartElement=()=>{const common={data:chartData,margin:{top:12,right:18,left:0,bottom:4}};
  if(chart==='pie'||chart==='donut')return <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={chartData} dataKey={yKey} nameKey={xKey} cx="50%" cy="48%" innerRadius={chart==='donut'?68:0} outerRadius={112} paddingAngle={3}>{chartData.map((_,i)=><Cell key={i} fill={COLORS[(i+palette)%COLORS.length]}/>)}</Pie><Tooltip/><Legend/></PieChart></ResponsiveContainer>;
  if(chart==='line')return <ResponsiveContainer width="100%" height="100%"><LineChart {...common}><CartesianGrid strokeDasharray="3 3" stroke="#273148"/><XAxis dataKey={xKey} stroke="#8290aa"/><YAxis stroke="#8290aa"/><Tooltip contentStyle={{background:'#111a2c',border:'1px solid #2c3852',borderRadius:12}}/><Line type="monotone" dataKey={yKey} stroke={COLORS[palette%COLORS.length]} strokeWidth={3} dot={{r:4}}/></LineChart></ResponsiveContainer>;
  if(chart==='scatter')return <ResponsiveContainer width="100%" height="100%"><ScatterChart><CartesianGrid stroke="#273148"/><XAxis dataKey={xKey} name={xKey} type="category" stroke="#8290aa"/><YAxis dataKey={yKey} name={yKey} stroke="#8290aa"/><Tooltip cursor={{strokeDasharray:'3 3'}}/><Scatter data={chartData} fill={COLORS[palette%COLORS.length]}/></ScatterChart></ResponsiveContainer>;
  if(chart==='area')return <ResponsiveContainer width="100%" height="100%"><AreaChart {...common}><CartesianGrid strokeDasharray="3 3" stroke="#273148"/><XAxis dataKey={xKey} stroke="#8290aa"/><YAxis stroke="#8290aa"/><Tooltip/><Area type="monotone" dataKey={yKey} stroke={COLORS[palette%COLORS.length]} fill={COLORS[palette%COLORS.length]} fillOpacity={.2}/></AreaChart></ResponsiveContainer>;
  return <ResponsiveContainer width="100%" height="100%"><BarChart {...common}><CartesianGrid strokeDasharray="3 3" stroke="#273148"/><XAxis dataKey={xKey} stroke="#8290aa"/><YAxis stroke="#8290aa"/><Tooltip contentStyle={{background:'#111a2c',border:'1px solid #2c3852',borderRadius:12}}/><Bar dataKey={yKey} fill={COLORS[palette%COLORS.length]} radius={[7,7,0,0]}/></BarChart></ResponsiveContainer>;
 };
 const stats=[{label:'Total records',value:data.length,icon:Activity},{label:'Numeric fields',value:numeric.length,icon:ChartNoAxesCombined},{label:'Visible records',value:filtered.length,icon:Filter},{label:'Live participants',value:people.length+1,icon:Users}];
 const VideoTile=({person,local=false})=><div className={`video-tile ${local?'local':''}`}><video ref={local?localVideo:el=>{if(el&&person.stream)el.srcObject=person.stream;}} autoPlay playsInline muted={local}/>{!local&&!person.stream&&<div className="avatar">{(person.name||'G').slice(0,1).toUpperCase()}</div>}{local&&!camera&&<div className="avatar">A</div>}<div className="tile-name">{local?'You':person.name}{local&&!mic&&<MicOff size={13}/>}</div><span className="tile-status">{local?'You':person.status||'Connecting'}</span></div>;
 return <div className="app-shell">
  <aside className="sidebar"><div className="brand"><div className="brand-mark">O</div><span>OGX<span className="brand-light">meet</span></span></div><div className="workspace-label">WORKSPACE</div><button className={`nav-item ${page==='home'?'active':''}`} onClick={()=>setPage('home')}><LayoutDashboard size={18}/> Overview</button><button className={`nav-item ${page==='data'?'active':''}`} onClick={()=>setPage('data')}><ChartNoAxesCombined size={18}/> Data studio</button><button className={`nav-item ${page==='meeting'?'active':''}`} onClick={()=>roomId?setPage('meeting'):createRoom()}><Video size={18}/> Meetings</button><div className="side-bottom"><div className="secure"><ShieldCheck size={17}/><div><b>Private workspace</b><small>Your data stays yours</small></div></div><div className="profile"><div className="profile-pic">AM</div><div><b>{name}</b><small>Workspace member</small></div><Settings size={17}/></div></div></aside>
  <main className="main-area"><header className="topbar"><div className="crumb">Workspace <span>/</span> {page==='home'?'Overview':page==='data'?'Data studio':'Live meeting'}</div><div className="top-actions"><span className="online-dot"></span><span className="top-online">All systems operational</span><button className="icon-btn"><Command size={17}/></button><div className="top-avatar">AM</div></div></header>
  {notice&&<div className="notice" onClick={()=>setNotice('')}>{notice}<span> ×</span></div>}
  {page==='home'&&<section className="page-content"><div className="welcome-row"><div><div className="eyebrow">MONDAY, DECEMBER 13, 2026</div><h1>Good afternoon, {name.split(' ')[0]} <span className="wave">✦</span></h1><p className="muted">Your space to meet, collaborate, and make data meaningful.</p></div><button className="primary-btn" onClick={createRoom}><Plus size={18}/> Start a meeting</button></div>
   <div className="hero-card"><div className="hero-copy"><div className="hero-tag"><span className="pulse"></span> YOUR COLLABORATION HUB</div><h2>Great ideas happen<br/><em>when we connect.</em></h2><p>Bring your team together and turn complex data into clear decisions — all in one place.</p><div className="hero-actions"><button className="white-btn" onClick={createRoom}><Video size={17}/> New meeting <ArrowRight size={16}/></button><button className="ghost-btn" onClick={()=>{setPage('meeting');setJoinCode('');}}>Join with a code</button></div></div><div className="hero-art"><div className="orbit orbit-one"></div><div className="orbit orbit-two"></div><div className="glass-panel panel-a"><ChartNoAxesCombined/><div className="mini-bars"><i/><i/><i/><i/><i/><i/></div></div><div className="glass-panel panel-b"><div className="mini-avatar">J</div><div><b>Team sync</b><small>4 people online</small></div><span className="green-dot"/></div><div className="hero-orb">O</div><div className="floating-dot d1"></div><div className="floating-dot d2"></div></div></div>
   <div className="section-head"><div><h3>Your workspace</h3><p className="muted">Everything you need, one click away.</p></div><span className="subtle-label">QUICK ACCESS</span></div><div className="quick-grid"><div className="quick-card" onClick={()=>setPage('data')}><div className="quick-icon purple"><ChartNoAxesCombined/></div><div><b>Data studio</b><p>Explore and visualize your data</p></div><ArrowRight className="quick-arrow"/></div><div className="quick-card" onClick={createRoom}><div className="quick-icon teal"><Video/></div><div><b>Instant meeting</b><p>Start a video call with your team</p></div><ArrowRight className="quick-arrow"/></div><div className="quick-card" onClick={()=>{setPage('meeting');setJoinCode('');}}><div className="quick-icon orange"><Users/></div><div><b>Join a room</b><p>Enter a meeting using its code</p></div><ArrowRight className="quick-arrow"/></div></div>
   <div className="join-panel"><div><h3>Have a meeting code?</h3><p className="muted">Enter the code shared by your host to join.</p></div><div className="join-form"><input value={joinCode} onChange={e=>setJoinCode(e.target.value)} placeholder="e.g. OGX-4821"/><button className="primary-btn" onClick={joinRoom}>Join meeting <ArrowRight size={16}/></button></div></div>
  </section>}
  {page==='data'&&<section className="page-content"><div className="page-heading"><div><div className="eyebrow">ANALYTICS WORKSPACE</div><h1>Data studio</h1><p className="muted">Turn your data into a story worth sharing.</p></div><label className="primary-btn upload-btn"><Upload size={17}/> Import data<input type="file" accept=".csv,.xlsx,.xls,.json" onChange={e=>importFile(e.target.files[0])} hidden/></label></div>
   <div className="stats-grid">{stats.slice(0,3).map((s,i)=><div className="stat-card" key={s.label}><div className="stat-icon">{React.createElement(s.icon,{size:18})}</div><small>{s.label}</small><strong>{s.value.toLocaleString()}</strong><span className="stat-note">{i===0?'Rows in current dataset':i===1?'Available for analysis':'After current filters'}</span></div>)}</div>
   <div className="studio-layout"><div className="chart-main"><div className="chart-card"><div className="chart-header"><div><div className="eyebrow">VISUAL EXPLORER</div><input className="chart-title-input" value={title} onChange={e=>setTitle(e.target.value)}/></div><div className="chart-tools"><button className="icon-btn" title="Export CSV" onClick={exportCsv}><Download size={17}/></button><button className="icon-btn" title="Share in meeting" onClick={()=>{socket.current?.emit('dashboard-sync',{data,chart,title});setNotice('Dashboard shared with the current meeting (if connected).')}}><MonitorUp size={17}/></button></div></div>
    <div className="chart-controls"><div className="chart-types">{[['bar','Bar'],['line','Line'],['area','Area'],['pie','Pie'],['donut','Donut'],['scatter','Scatter']].map(([v,l])=><button key={v} className={chart===v?'selected':''} onClick={()=>setChart(v)}>{l}</button>)}</div><div className="select-row"><label>X axis<select value={xKey} onChange={e=>setXKey(e.target.value)}>{columns.map(c=><option key={c}>{c}</option>)}</select></label><label>Y axis<select value={yKey} onChange={e=>setYKey(e.target.value)}>{numeric.map(c=><option key={c}>{c}</option>)}</select></label></div></div>
    <div className="chart-area">{numeric.length&&columns.length?chartElement():<div className="empty-state">Import a dataset with at least one numeric column to build a chart.</div>}</div><div className="chart-footer"><span><span className="online-dot"></span> {filtered.length} data points displayed</span><button className="text-btn" onClick={()=>setPalette((palette+1)%COLORS.length)}>Change chart color <span className="color-dot" style={{background:COLORS[palette]}}/></button></div></div>
    <div className="table-card"><div className="table-heading"><div><b>Data preview</b><small>Showing {Math.min(filtered.length,8)} of {filtered.length} rows</small></div><div className="search-box"><Search size={15}/><input placeholder="Filter rows..." value={filter} onChange={e=>setFilter(e.target.value)}/></div></div><div className="table-scroll"><table><thead><tr>{columns.map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{filtered.slice(0,8).map((r,i)=><tr key={i}>{columns.map(c=><td key={c}>{String(r[c]??'—')}</td>)}</tr>)}</tbody></table></div></div>
   </div><aside className="config-card"><div className="config-title"><Settings size={17}/> Chart settings</div><label>Chart title<input value={title} onChange={e=>setTitle(e.target.value)}/></label><label>Category / X axis<select value={xKey} onChange={e=>setXKey(e.target.value)}>{columns.map(c=><option key={c}>{c}</option>)}</select></label><label>Value / Y axis<select value={yKey} onChange={e=>setYKey(e.target.value)}>{numeric.map(c=><option key={c}>{c}</option>)}</select></label><div className="config-divider"></div><b className="small-heading">DATASET</b><div className="dataset-info"><div className="file-icon">CSV</div><div><b>Current dataset</b><small>{data.length} rows · {columns.length} columns</small></div></div><button className="outline-btn full" onClick={()=>setData(sample)}>Restore sample data</button><button className="outline-btn full" onClick={()=>socket.current?.emit('dashboard-sync',{data,chart,title})}><MonitorUp size={15}/> Share dashboard</button><div className="tip-box"><ShieldCheck size={17}/><p>Your imported data is processed in this browser session. Avoid uploading confidential information to a shared device.</p></div></aside></div>
  </section>}
  {page==='meeting'&&<section className="meeting-page"><div className="meeting-top"><div><div className="eyebrow">LIVE COLLABORATION</div><h1>Team meeting <span className="live-pill"><i/> LIVE</span></h1><p className="muted">Room <b>{roomId}</b> · {connected?'Signaling connected':'Connecting to server…'}</p></div><div className="meeting-top-actions"><button className="outline-btn" onClick={copyInviteLink}><Copy size={15}/> Copy invite link</button><button className="outline-btn" onClick={()=>setPage('data')}><ChartNoAxesCombined size={16}/> Data studio</button></div></div>
   <div className="meeting-layout"><div className="meeting-stage"><div className={`video-grid ${layout==='table'?'table-layout':''}`}><VideoTile local/>{people.map(p=><VideoTile key={p.id} person={p}/>)}</div>{layout==='table'&&<div className="table-scene"><div className="conference-table"><div className="table-shine"/></div><span className="scene-label"><Armchair size={14}/> VIRTUAL CONFERENCE ROOM</span></div>}<div className="stage-bottom"><span><span className="online-dot"/> {people.length+1} participant{people.length===0?'':'s'}</span><div><button className={layout==='grid'?'layout-active':''} onClick={()=>setLayout('grid')}><Grid2X2 size={15}/> Grid</button><button className={layout==='table'?'layout-active':''} onClick={()=>setLayout('table')}><Armchair size={15}/> Virtual table</button></div></div>
    <div className="meeting-controls"><button className={`control-btn ${mic?'':'off'}`} onClick={toggleMic}>{mic?<Mic/>:<MicOff/>}<small>{mic?'Mute':'Unmute'}</small></button><button className={`control-btn ${camera?'':'off'}`} onClick={toggleCamera}>{camera?<Video/>:<VideoOff/>}<small>{camera?'Stop video':'Start video'}</small></button><button className={`control-btn ${screen?'sharing':''}`} onClick={shareScreen}><MonitorUp/><small>{screen?'Stop share':'Share screen'}</small></button><button className="control-btn" onClick={()=>setShowChat(!showChat)}><MessageCircle/><small>Chat</small></button><button className="control-btn" onClick={()=>setPage('data')}><ChartNoAxesCombined/><small>Present data</small></button><button className="end-btn" onClick={()=>{stopMedia();setPage('home');history.pushState({},'','/');}}><PhoneOff size={19}/><small>Leave</small></button></div>
   </div><aside className={`meeting-side ${showChat?'chat-open':''}`}><div className="side-tabs"><b>{showChat?'Meeting chat':'Participants'}</b><button className="icon-btn" onClick={()=>setShowChat(!showChat)}><PanelRightClose size={17}/></button></div>{showChat?<><div className="chat-messages">{messages.map((m,i)=><div className="chat-message" key={i}><b>{m.name}</b><p>{m.text}</p><small>{new Date(m.time).toLocaleTimeString()}</small></div>)}</div><div className="chat-compose"><input value={chat} onChange={e=>setChat(e.target.value)} onKeyDown={e=>e.key==='Enter'&&sendMessage()} placeholder="Write a message..."/><button onClick={sendMessage}><Send size={16}/></button></div></>:<><div className="participant-count"><Users size={15}/> {people.length+1} in this meeting</div><div className="participant-row"><div className="profile-pic">AM</div><div><b>You</b><small>Meeting host</small></div><span className="you-tag">YOU</span></div>{people.map(p=><div className="participant-row" key={p.id}><div className="profile-pic remote">{p.name?.slice(0,1)||'G'}</div><div><b>{p.name}</b><small>{p.status||'Participant'}</small></div><span className="participant-dot"/></div>)}<div className="invite-box"><b>Invite people</b><p>Share the room link to bring others in.</p><button className="outline-btn full" onClick={copyInviteLink}><Copy size={14}/> Copy invite link</button></div><div className="meeting-note"><ShieldCheck size={16}/> Your meeting is protected by an encrypted WebRTC connection in transit.</div></>}</aside></div>
  </section>}
  <footer className="footer"><span>© 2026 OGXmeet. Meet. Think. Visualize.</span><span>Designed for better collaboration <span className="footer-star">✦</span></span></footer>
 </main></div>
}
export default App;
