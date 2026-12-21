// Shared local pixel art for the ice games and the Games gallery.
(() => {
'use strict';
function canvasArt(draw,size=48){
  const c=document.createElement('canvas');c.width=c.height=size;
  const x=c.getContext('2d');x.imageSmoothingEnabled=false;draw(x,size);return c.toDataURL('image/png');
}
function rect(x,c,a,b,w,h){x.fillStyle=c;x.fillRect(a,b,w,h);}
function poly(x,c,points){x.fillStyle=c;x.beginPath();x.moveTo(...points[0]);for(const p of points.slice(1))x.lineTo(...p);x.closePath();x.fill();}
function ellipse(x,c,a,b,w,h){x.fillStyle=c;x.beginPath();x.ellipse(a,b,w,h,0,0,Math.PI*2);x.fill();}
function line(x,c,points,width=1){x.strokeStyle=c;x.lineWidth=width;x.lineCap='butt';x.lineJoin='miter';x.beginPath();x.moveTo(...points[0]);for(const p of points.slice(1))x.lineTo(...p);x.stroke();}
function rng(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}

function fireSprite(blue) {
  return canvasArt(x => {
    ellipse(x,'#15344370',24,43,17,3);
    if (blue) {
      // A cyan corona with detached wisps behind Blaze's dark outline.
      poly(x,'#0062ff',[[1,34],[3,21],[6,16],[6,6],[14,11],[17,5],[20,8],[24,0],[31,6],[33,10],[35,6],[39,15],[45,20],[43,24],[47,30],[45,39],[38,45],[8,45],[2,39]]);
      poly(x,'#72faff',[[2,33],[5,20],[8,16],[7,8],[15,13],[17,6],[20,10],[24,1],[30,7],[31,13],[35,8],[38,16],[43,20],[42,24],[46,31],[44,38],[37,44],[10,44],[4,39]]);
      rect(x,'#019aff',3,10,2,4);
      rect(x,'#23cfff',41,4,2,3);
    }
    // Sparks above the flame and two small flaring ears.
    rect(x,blue ? '#43dcff' : '#ffae45',10,4,3,3);rect(x,blue ? '#d8fbff' : '#ffdc72',11,4,1,1);
    rect(x,blue ? '#0183ff' : '#f76339',37,8,3,3);rect(x,blue ? '#82faff' : '#ffb54c',38,7,2,2);
    poly(x,blue ? '#081c50' : '#411c35',[[4,31],[5,23],[9,17],[9,10],[14,13],[17,8],[20,12],[24,2],[28,7],[30,15],[34,10],[36,16],[41,20],[44,30],[43,37],[39,41],[35,44],[12,44],[7,40]]);
    poly(x,blue ? '#113d9f' : '#9b2840',[[6,30],[8,23],[12,18],[12,14],[16,17],[19,12],[22,18],[25,5],[28,13],[29,20],[34,15],[37,21],[40,23],[42,30],[41,36],[37,40],[31,42],[15,42],[9,38]]);
    poly(x,blue ? '#0183ff' : '#ec4a39',[[8,30],[10,23],[15,19],[19,16],[22,21],[25,10],[28,19],[34,20],[38,25],[40,31],[38,37],[34,40],[17,41],[11,37]]);
    poly(x,blue ? '#31bfff' : '#ff743d',[[11,27],[14,22],[20,21],[25,15],[28,22],[33,22],[37,29],[35,33],[30,31],[22,31],[14,33]]);
    poly(x,blue ? '#71e9ff' : '#ffaf50',[[18,20],[24,19],[26,13],[27,21],[31,23],[26,26],[20,25]]);
    poly(x,blue ? '#d6ffff' : '#ffe37b',[[24,18],[25,14],[26,20],[29,23],[25,24],[23,22]]);
    // Far-side shadow / chunky foot shapes.
    poly(x,blue ? '#0452cb' : '#bd333a',[[8,32],[13,35],[18,39],[31,39],[38,34],[38,38],[33,42],[15,42],[10,39]]);
    rect(x,blue ? '#0c317d' : '#762739',10,39,9,4);rect(x,blue ? '#0c317d' : '#762739',29,39,9,4);
    rect(x,blue ? '#63e1ff' : '#ff9b4b',11,38,7,3);rect(x,blue ? '#63e1ff' : '#ff9b4b',30,38,7,3);
    // Face: eyes, dark eyebrows, curious expression.
    rect(x,blue ? '#09366b' : '#6a2635',13,25,9,2);rect(x,blue ? '#09366b' : '#6a2635',27,25,9,2);
    rect(x,blue ? '#061d48' : '#36192c',14,27,8,9);rect(x,blue ? '#061d48' : '#36192c',27,27,8,9);
    rect(x,blue ? '#e2fbff' : '#fff4c1',15,28,6,7);rect(x,blue ? '#e2fbff' : '#fff4c1',28,28,6,7);
    rect(x,blue ? '#082342' : '#362332',18,30,3,4);rect(x,blue ? '#082342' : '#362332',31,30,3,4);
    rect(x,'#ffffff',18,29,1,1);rect(x,'#ffffff',31,29,1,1);
    rect(x,blue ? '#0a387e' : '#8b3037',22,36,6,2);rect(x,blue ? '#baf6ff' : '#f9c16e',24,37,2,1);
    rect(x,blue ? '#68e7ff' : '#fc9559',10,35,3,2);rect(x,blue ? '#68e7ff' : '#fc9559',36,35,3,2);
  });
}

const runnerSprite=canvasArt(x=>{
  // Original rockhopper penguin: golden crest, slate plumage and orange feet.
  ellipse(x,'#10243570',24,43,18,3);
  // Feet, with a dark pixel outline and warm highlights.
  poly(x,'#713f32',[[9,37],[18,37],[22,41],[22,44],[9,44],[6,42]]);
  poly(x,'#713f32',[[26,41],[30,37],[39,37],[42,42],[39,44],[26,44]]);
  poly(x,'#ed9c45',[[10,38],[17,38],[21,41],[20,43],[10,43],[8,41]]);
  poly(x,'#ed9c45',[[27,41],[31,38],[38,38],[40,41],[38,43],[27,43]]);
  rect(x,'#ffd176',10,39,7,1);rect(x,'#ffd176',31,39,7,1);
  // Flippers and compact oval body.
  poly(x,'#12293e',[[13,15],[9,18],[5,25],[3,31],[5,35],[10,34],[12,31],[13,40],[19,42],[29,42],[36,39],[37,31],[40,34],[45,33],[43,26],[39,19],[35,15],[33,9],[28,6],[20,6],[15,9]]);
  poly(x,'#31546a',[[11,18],[7,24],[6,30],[9,31],[13,25],[14,20]]);
  poly(x,'#31546a',[[34,18],[39,22],[42,29],[40,31],[35,25],[34,21]]);
  poly(x,'#244459',[[15,18],[16,10],[21,8],[28,8],[33,11],[35,21],[36,33],[33,38],[28,40],[20,40],[15,37],[13,32]]);
  poly(x,'#365c70',[[16,17],[17,11],[22,9],[27,9],[32,12],[33,17],[29,16],[23,15],[18,18]]);
  // Cream chest tapering into the white face patches.
  poly(x,'#b5cfd6',[[16,25],[19,22],[29,22],[33,26],[34,33],[31,37],[27,39],[20,39],[16,36],[14,32]]);
  poly(x,'#f4f6e9',[[18,25],[21,23],[27,23],[31,26],[32,32],[30,35],[27,37],[20,37],[17,34],[16,31]]);
  // Distinctive golden eyebrow crests.
  poly(x,'#a77730',[[7,8],[16,11],[20,15],[18,18],[12,14],[9,14]]);
  poly(x,'#a77730',[[41,8],[32,11],[28,15],[30,18],[36,14],[39,14]]);
  poly(x,'#f5d269',[[7,7],[12,9],[18,12],[20,15],[17,15],[12,12],[9,12]]);
  poly(x,'#f5d269',[[41,7],[36,9],[30,12],[28,15],[31,15],[36,12],[39,12]]);
  rect(x,'#ffeaa5',12,10,4,1);rect(x,'#ffeaa5',32,10,4,1);
  // Eyes and wedge-shaped beak.
  rect(x,'#d7eced',16,17,6,6);rect(x,'#d7eced',26,17,6,6);
  rect(x,'#25333e',18,18,3,4);rect(x,'#25333e',27,18,3,4);
  rect(x,'#963c3d',19,19,1,2);rect(x,'#963c3d',28,19,1,2);
  rect(x,'#ffffff',18,18,1,1);rect(x,'#ffffff',27,18,1,1);
  poly(x,'#803f31',[[20,23],[24,21],[28,23],[27,26],[24,28],[21,26]]);
  poly(x,'#f0a447',[[21,23],[24,22],[27,23],[26,25],[24,26],[22,25]]);
  rect(x,'#ffd079',23,23,2,1);
});
function tileArt(seed,water) {
  return canvasArt((x,S)=>{
    const random=rng(seed*191+17);
    if(!water){
      rect(x,'#80bed8',0,0,S,S);
      rect(x,'#c9ebf4',1,1,S-2,S-4);
      const shades=['#c0e5f1','#b0dce9','#b8e1ee','#d7f1f8','#cdebf3','#a6d3e6'];
      // Ice facets in random variations; soft enough not to interfere with pieces.
      poly(x,shades[seed%6],[[2,2],[S-2,2],[S-2,15],[24,29],[2,13]]);
      poly(x,shades[(seed+2)%6],[[2,13],[24,29],[S-2,15],[S-2,S-3],[2,S-3]]);
      poly(x,'#e5f7fb65',[[4,6],[13,4],[39,30],[35,32]]);
      poly(x,'#e2f4fb80',[[6,8],[11,7],[30,25],[27,26]]);
      // Tiny frost scratches.
      for(let i=0;i<6;i++){
        const a=4+Math.floor(random()*(S-10)),b=5+Math.floor(random()*(S-11));
        line(x,i%2?'#80bed831':'#f3ffff70',[[a,b],[Math.min(S-3,a+4+Math.floor(random()*7)),b+1]],1);
      }
      if(seed%3===0)line(x,'#78b4cc70',[[S-1,Math.floor(S*.30)],[S-10,20],[S-13,16],[S-24,22]],1);
      if(seed%4===1)line(x,'#83b6ca66',[[2,35],[12,30],[15,35],[23,36]],1);
      rect(x,'#ecf9fcba',1,1,S-2,1);rect(x,'#effbff91',1,2,1,S-5);
      rect(x,'#6cacc8',1,S-2,S-2,1);rect(x,'#7db5cd',S-2,2,1,S-4);
    }else{
      rect(x,'#123b62',0,0,S,S);
      rect(x,'#13476e',1,1,S-2,S-2);
      poly(x,'#1b5279',[[1,8],[17,2],[29,7],[S-1,3],[S-1,16],[29,23],[11,17],[1,23]]);
      poly(x,'#0e395f',[[1,34],[16,28],[30,32],[S-1,26],[S-1,46],[18,43],[1,47]]);
      for(let i=0;i<7;i++){
        let a=Math.floor(random()*(S-14)),b=3+Math.floor(random()*(S-8)),w=6+Math.floor(random()*13);
        line(x,i%3===0?'#3483ac99':i%3===1?'#22688d':'#74b6d45b',[[a,b],[Math.min(S-1,a+w*.4),b-1],[Math.min(S-1,a+w*.8),b+1],[Math.min(S-1,a+w),b]],i%3===0?2:1);
      }
      if(seed%4===0){poly(x,'#7eb5d1a3',[[4,5],[11,3],[14,7],[7,11]]);poly(x,'#c4e6ef99',[[4,5],[11,3],[10,6],[6,7]]);}
      rect(x,'#0e2b4b',0,0,S,1);rect(x,'#0e2d4d',0,S-1,S,1);
    }
  });
}

const art = {
  runner: runnerSprite,
  chaser: fireSprite(false),
  blaze: fireSprite(true),
  ice: Array.from({length: 8}, (_, i) => tileArt(i+1, false)),
  water: Array.from({length: 8}, (_, i) => tileArt(i+1, true))
};
window.IceArt = art;
document.querySelectorAll('img[data-sprite]').forEach(img => { img.src = art[img.dataset.sprite]; });
})();
