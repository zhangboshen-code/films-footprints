/* Render the unlocked resident's reply as a locally downloadable postcard. */
window.saveValleyLetter = async function saveValleyLetter(letter, landscape='assets/valley-seasons/winter-day-home.webp?v=26') {
  if (!letter?.delivered || !letter.reply) throw new Error('This reply has not arrived.');
  const ink='#1c3b43', paper='#f3eedf';
  const canvas=document.createElement('canvas');canvas.width=1440;canvas.height=1040;
  const pen=canvas.getContext('2d');
  const art=new Image();art.src=landscape;await art.decode();
  const serif='"Songti SC","STSong","SimSun",Georgia,serif';
  const sans='"Microsoft YaHei","PingFang SC",sans-serif';
  pen.fillStyle=paper;pen.fillRect(0,0,1440,1040);
  pen.fillStyle=ink;pen.font='bold 21px Georgia';pen.fillText('VALLEY LETTERS',55,53);
  pen.font='19px '+serif;pen.textAlign='right';pen.fillText('山谷邮政  /  山路来信',1385,53);pen.textAlign='left';
  const x=52,y=78,w=1336,h=470,srcH=Math.min(art.naturalHeight,art.naturalWidth*h/w);
  pen.drawImage(art,0,(art.naturalHeight-srcH)*.52,art.naturalWidth,srcH,x,y,w,h);
  const shade=pen.createLinearGradient(0,y+h*.56,0,y+h);
  shade.addColorStop(0,'transparent');shade.addColorStop(1,'rgba(13,30,39,.69)');
  pen.fillStyle=shade;pen.fillRect(x,y,w,h);
  pen.fillStyle='#fff4dd';pen.font='44px '+serif;pen.fillText('山谷来信',88,y+h-36);
  pen.strokeStyle='#b5ab92';pen.lineWidth=1;pen.beginPath();pen.moveTo(930,595);pen.lineTo(930,970);pen.stroke();
  pen.fillStyle=ink;pen.font='bold 35px '+serif;pen.fillText(letter.title,72,629);
  // Wrap by glyph width so the same card works with native CJK fonts.
  pen.font='27px '+serif;const [message]=letter.reply.split('——');
  let line='',ly=690;for(const ch of message){if(pen.measureText(line+ch).width>790&&line){pen.fillText(line,72,ly);ly+=50;line='';}line+=ch;}
  if(line)pen.fillText(line,72,ly);
  pen.font='21px '+sans;pen.fillText(letter.sender,72,Math.min(949,ly+68));
  const stampInk=['#9d513a','#54765d','#596483'][letter.index]||ink;
  const stampText=['溪桥','林口','山顶'][letter.index]||'山谷';
  pen.save();pen.translate(1240,678);pen.rotate(-.12);pen.strokeStyle=stampInk;pen.fillStyle=stampInk;
  for(const radius of [69,61]){pen.lineWidth=radius===69?3:1.5;pen.beginPath();pen.arc(0,0,radius,0,2*Math.PI);pen.stroke();}
  pen.textAlign='center';pen.font='bold 29px '+serif;pen.fillText(stampText,0,4);
  pen.font='13px Georgia';pen.fillText('VALLEY POST',0,27);pen.restore();
  pen.fillStyle=ink;pen.font='19px '+sans;pen.fillText('收件人',978,807);
  pen.font='33px '+serif;pen.fillText('山谷里的访客',978,858);
  pen.strokeStyle='#b5ab92';pen.beginPath();pen.moveTo(978,883);pen.lineTo(1360,883);pen.stroke();
  pen.fillStyle='#617676';pen.font='16px '+sans;pen.fillText('制卡日期   '+new Date().toLocaleDateString('zh-CN'),978,934);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if(!blob)throw new Error('Unable to encode postcard.');
  const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='山谷来信-'+stampText+'.png';
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
};
