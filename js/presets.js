// Starting points. Speeds and sight heights are estimates; coefficients come from the bullet makers.
const rifle=(id,name,chambering,barrel,zone=6,sight=1.5,si=100)=>({id,name,chambering,barrel,sight,zone,si,sightEst:sight});
const bullet=(id,name,dia,wt,model,bc)=>({id,name,dia,wt,model,bc});
const cart=(id,chambering,bulletId,kind,product,mv,why)=>({id,name:'',chambering,bulletId,kind,product,powder:'',charge:null,brass:'',primer:'',mv,est:{mv,why}});

const RIFLES=[
  rifle('r-65cm','6.5 Creedmoor','6.5 Creedmoor',22),
  rifle('r-243','.243 Win','.243 Win',20),
  rifle('r-22cm','.22 Creedmoor','.22 Creedmoor',20,4),
  rifle('r-3006','.30-06','.30-06',null),
  rifle('r-556','5.56 AR','5.56 NATO',14.5,4,2.6),
  rifle('r-300blk','300 Blackout','300 Blackout',7.5,6,2.6),
  rifle('r-22lr','.22 LR','.22 LR',null,2,1.5,50)
];
const BULLETS=[
  bullet('b-143eldx','Hornady ELD-X',.264,143,'G7',.314),
  bullet('b-140eh','Berger Elite Hunter',.264,140,'G7',.310),
  bullet('b-129sst','Hornady SST',.264,129,'G1',.485),
  bullet('b-127lrx','Barnes LRX',.264,127,'G1',.468),
  bullet('b-90eldx','Hornady ELD-X',.243,90,'G7',.206),
  bullet('b-80eldx','Hornady ELD-X',.224,80,'G7',.244),
  bullet('b-165ttsx','Barnes TTSX',.308,165,'G1',.442),
  bullet('b-168ch','Berger Classic Hunter',.308,168,'G7',.251),
  bullet('b-55vmax','Hornady V-MAX',.224,55,'G1',.255),
  bullet('b-110vmax','Hornady V-MAX',.308,110,'G1',.290),
  bullet('b-40mm','CCI Mini-Mag',.223,40,'G1',.130)
];
const CARTRIDGES=[
  cart('c-0','6.5 Creedmoor','b-143eldx','factory','Hornady',2650,'Hornady lists 2,700 fps for its factory load from a 24 inch barrel. I took a little off for a 22 inch barrel.'),
  cart('c-1','6.5 Creedmoor','b-140eh','hand','',2650,'This is a typical speed for this weight, not one from a load table.'),
  cart('c-2','6.5 Creedmoor','b-129sst','hand','',2800,'Hornady’s Superformance factory load lists 2,950 fps from a 24 inch barrel. Most handloads run slower.'),
  cart('c-3','6.5 Creedmoor','b-127lrx','hand','',2750,'Barnes lists top speeds of 2,738 to 2,883 fps from a 24 inch barrel, depending on powder.'),
  cart('c-4','.243 Win','b-90eldx','factory','Hornady',3050,'Hornady lists 3,150 fps for its factory load from a 24 inch barrel. I took some off for a 20 inch barrel.'),
  cart('c-5','.22 Creedmoor','b-80eldx','factory','Hornady',3185,'Hornady lists 3,285 fps for its factory load from a 24 inch barrel. I took some off for a 20 inch barrel.'),
  cart('c-6','.30-06','b-165ttsx','hand','',2725,'Barnes lists 2,651 to 2,825 fps with H4350.'),
  cart('c-7','.30-06','b-168ch','hand','',2700,'This is a typical speed for this weight, not one from a load table.'),
  cart('c-8','.223 Rem','b-55vmax','factory','',2850,'Lucky Gunner’s test of .223 loads with 55 grain bullets measured 2,785 to 2,906 fps from a 14.5 inch barrel.'),
  cart('c-9','300 Blackout','b-110vmax','factory','Hornady',2055,'Lucky Gunner measured 2,055 fps for Hornady’s factory load from a 7.5 inch barrel.'),
  cart('c-10','.22 LR','b-40mm','factory','CCI',1235,'This is CCI’s listed speed.')
];
const seed=()=>structuredClone({rifles:RIFLES,bullets:BULLETS,cartridges:CARTRIDGES});

export {seed};
