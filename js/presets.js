// Starting points. Speeds are estimates; coefficients come from the bullet makers.
const P=[
 ['6.5 Creedmoor, 143 ELD-X','G7',.314,2650,143,6,1.5,100,'Hornady lists 2,700 fps for its factory load from a 24 inch barrel. I took a little off for a 22 inch barrel.'],
 ['6.5 Creedmoor, 140 Elite Hunter','G7',.310,2650,140,6,1.5,100,'This is a typical speed for this weight, not one from a load table.'],
 ['6.5 Creedmoor, 129 SST','G1',.485,2800,129,6,1.5,100,'Hornady’s Superformance factory load lists 2,950 fps from a 24 inch barrel. Most handloads run slower.'],
 ['6.5 Creedmoor, 127 LRX','G1',.468,2750,127,6,1.5,100,'Barnes lists top speeds of 2,738 to 2,883 fps from a 24 inch barrel, depending on powder.'],
 ['.243 Win, 90 ELD-X','G7',.206,3050,90,6,1.5,100,'Hornady lists 3,150 fps for its factory load from a 24 inch barrel. I took some off for a 20 inch barrel.'],
 ['.22 Creedmoor, 80 ELD-X','G7',.244,3185,80,4,1.5,100,'Hornady lists 3,285 fps for its factory load from a 24 inch barrel. I took some off for a 20 inch barrel.'],
 ['.30-06, 165 TTSX','G1',.442,2725,165,6,1.5,100,'Barnes lists 2,651 to 2,825 fps with H4350.'],
 ['.30-06, 168 Classic Hunter','G7',.251,2700,168,6,1.5,100,'This is a typical speed for this weight, not one from a load table.'],
 ['5.56 AR, 14.5 in, 55 V-MAX','G1',.255,2850,55,4,2.6,100,'Lucky Gunner’s test of .223 loads with 55 grain bullets measured 2,785 to 2,906 fps from a 14.5 inch barrel.'],
 ['300 Blackout, 7.5 in, 110 V-MAX','G1',.290,2055,110,6,2.6,100,'Lucky Gunner measured 2,055 fps for Hornady’s factory load from a 7.5 inch barrel.'],
 ['.22 LR, 40 gr Mini-Mag','G1',.130,1235,40,2,1.5,50,'This is CCI’s listed speed.']
].map(([name,model,bc,mv,wt,zone,sight,si,why],i)=>({id:'p'+i,name,model,bc,mv,wt,zone,sight,si,alt:750,temp:50,why}));

export {P};
