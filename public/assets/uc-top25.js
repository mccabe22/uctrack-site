// Top 25 lists on the record pages. Data comes from the results database (Supabase function "top-lists").
(function () {
  var API = 'https://fghogpajdvpbrhifbedy.supabase.co/functions/v1/top-lists';
  var CLS = ['Senior', 'Junior', 'Sophomore', 'Freshman'];
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // One spelling for each place. First match wins.
  var PLACES = [
    [/bennett|bubble, toms|rothman|^toms river, nj$/i, 'Bennett Complex, Toms River, NJ'],
    [/ocean breeze|^staten island$/i, 'Ocean Breeze T&F Complex, Staten Island, NY'],
    [/reggie lewis center & |track (at|@) new balance/i, 'The TRACK at New Balance, Boston, MA'],
    [/reggie lewis/i, 'Reggie Lewis Center, Boston, MA'],
    [/jersey city armory/i, 'Jersey City Armory, Jersey City, NJ'],
    [/armory/i, 'Armory T&F Center, New York, NY'],
    [/lawrenceville (school|hs)|lavino field/i, 'The Lawrenceville School, Lawrenceville, NJ'],
    [/ott center/i, 'Ott Center, Philadelphia, PA'],
    [/franklin field/i, 'Franklin Field, Philadelphia, PA'],
    [/a ?& ?t|marcus t\. johnson/i, 'North Carolina A&T, Greensboro, NC'],
    [/jost|south plainfield/i, 'Frank Jost Field, South Plainfield, NJ'],
    [/old brid?e (hs|high)|old bridge (hs|high)/i, 'Old Bridge High School, Matawan, NJ'],
    [/hub ?stei?n|hub ?stine|plainfield track$|plainfield track, plainfield|milt campbell/i, 'Hub Stine Field, Plainfield, NJ'],
    [/north plainfield/i, 'North Plainfield High School, North Plainfield, NJ'],
    [/kehler|westfie?l?d/i, 'Kehler Stadium, Westfield, NJ'],
    [/livingston/i, 'Governor Livingston High School, Berkeley Heights, NJ'],
    [/notre dame/i, 'Notre Dame High School, Lawrenceville, NJ'],
    [/christian brothers|sheehan/i, 'Christian Brothers Academy, Lincroft, NJ'],
    [/roggy|^holmdel high/i, 'Holmdel High School, Holmdel, NJ'],
    [/vianney/i, 'St. John Vianney High School, Holmdel, NJ'],
    [/arthur l/i, 'Arthur L. Johnson High School, Clark, NJ'],
    [/franklin (high school|hs)/i, 'Franklin High School, Somerset, NJ'],
    [/metuchen/i, 'Metuchen High School, Metuchen, NJ', /joe|joseph/i, 'St. Joseph High School, Metuchen, NJ'],
    [/pennsauken/i, 'Pennsauken High School, Pennsauken, NJ'],
    [/egg harbor/i, 'Egg Harbor Township High School, Egg Harbor Township, NJ'],
    [/stockton/i, 'Stockton University, Galloway, NJ'],
    [/^ridge (high school|hs)/i, 'Ridge High School, Basking Ridge, NJ'],
    [/kelly ath/i, 'Kelly Athletic Complex, West Orange, NJ'],
    [/donovan/i, 'Donovan Catholic High School, Toms River, NJ'],
    [/williams field/i, 'Williams Field, Elizabeth, NJ'],
    [/dunn center/i, 'Dunn Center, Elizabeth, NJ'],
    [/south pasadena/i, 'South Pasadena High School, South Pasadena, CA'],
    [/arcadia/i, 'Arcadia High School, Arcadia, CA'],
    [/central regional|central reional/i, 'Central Regional High School, Bayville, NJ'],
    [/north(ern)? burlington/i, 'Northern Burlington Regional High School, Columbus, NJ'],
    [/metro homes|investors field|^summit h/i, 'Investors Field, Summit, NJ'],
    [/middletown (north|high school north)/i, 'Middletown North High School, Middletown, NJ'],
    [/scotch plains/i, 'Scotch Plains-Fanwood High School, Scotch Plains, NJ'],
    [/father judge/i, 'Father Judge High School, Philadelphia, PA'],
    [/cranford/i, 'Memorial Field, Cranford, NJ'],
    [/buena/i, 'Buena Regional High School, Buena, NJ'],
    [/edison park/i, 'Thomas Edison Park, Edison, NJ'],
    [/east brunswick/i, 'East Brunswick High School, East Brunswick, NJ'],
    [/va sports|virginia beach/i, 'Virginia Beach Sports Center, Virginia Beach, VA'],
    [/myrtle/i, 'Doug Shaw Memorial Stadium, Myrtle Beach, SC'],
    [/bullis/i, 'Bullis School, Potomac, MD'],
    [/neptune/i, 'Neptune High School, Neptune, NJ'],
    [/icahn/i, 'Icahn Stadium, New York, NY'],
    [/randolph/i, 'Randolph High School, Randolph, NJ'],
    [/morris hills/i, 'Morris Hills High School, Rockaway, NJ'],
    [/goshen/i, 'Goshen High School, Goshen, NY'],
    [/underhill/i, 'Underhill Field, Maplewood, NJ'],
    [/^howell/i, 'Howell High School, Howell, NJ'],
    [/rahway river/i, 'Rahway River Park, Rahway, NJ'],
    [/^union catholic/i, 'Union Catholic High School, Scotch Plains, NJ'],
    [/^union high/i, 'Union High School, Union, NJ'],
    [/hayward/i, 'Hayward Field, Eugene, OR'],
    [/princeton/i, 'Princeton University, Princeton, NJ'],
    [/white plains/i, 'White Plains High School, White Plains, NY'],
    [/hillsborough/i, 'Hillsborough High School, Hillsborough, NJ'],
    [/millburn/i, 'Millburn High School, Millburn, NJ'],
    [/12th rock/i, '12th Rock Sports Complex, Middletown, NY'],
    [/drew univ/i, 'Drew University, Madison, NJ'],
    [/west ?ches?ter henderson/i, 'West Chester Henderson High School, West Chester, PA'],
    [/hillside/i, 'Hillside High School, Hillside, NJ'],
    [/new providence/i, 'New Providence High School, New Providence, NJ'],
    [/^linden/i, 'Linden High School, Linden, NJ'],
    [/renton/i, 'Renton Memorial Stadium, Renton, WA'],
    [/sandburg|old brid?g?e/i, 'Lombardi Field, Old Bridge, NJ'],
    [/colts neck/i, 'Colts Neck High School, Colts Neck, NJ'],
    [/roselle park/i, 'Roselle Park High School, Roselle Park, NJ'],
    [/roselle catholic/i, 'Roselle Catholic High School, Roselle, NJ'],
    [/stroudsburg/i, 'East Stroudsburg University, East Stroudsburg, PA'],
    [/seton hall/i, 'Seton Hall University, South Orange, NJ'],
    [/fairleigh/i, 'Fairleigh Dickinson University, Hackensack, NJ'],
    [/southern illinois/i, 'Southern Illinois University Edwardsville, Edwardsville, IL'],
    [/pingry/i, 'The Pingry School, Basking Ridge, NJ'],
    [/overpeck/i, 'Overpeck Park, Palisades Park, NJ'],
    [/raritan/i, 'Raritan High School, Hazlet, NJ'],
    [/iona prep/i, 'Iona Preparatory School, New Rochelle, NY'],
    [/brown univ/i, 'Brown University, Providence, RI'],
    [/willingboro/i, 'Willingboro High School, Willingboro, NJ'],
    [/brearley/i, 'David Brearley High School, Kenilworth, NJ'],
    [/not available|^n\/a$|^$/i, '']
  ];
  // One name for each championship. Dual meets keep their own names.
  var MEETS = [
    [/not available|^n\/a$|^$/i, ''],
    [/en route|decathlon|heptathlon|multis/i, null],
    [/union co(unty)?\.? .*relay/i, 'Union County Relay Championships'],
    [/(union )?county conf|^ucc /i, 'Union County Conference Championships'],
    [/union county.*(jv)/i, 'Union County JV Championships'],
    [/union county.*(frosh|novice)/i, 'Union County Frosh/Novice Championships'],
    [/union county.*(pod|qualif)/i, 'Union County Qualifying Meet'],
    [/union co(unty)?\.? /i, 'Union County Championships'],
    [/(njctc|catholic|nj ?catholic).*relay/i, 'NJCTC Relays'],
    [/njctc.*(frosh|frson)/i, 'NJCTC Frosh/Soph Championships'],
    [/njctc.*finale/i, 'NJCTC Season Finale'],
    [/njctc|catholic conf/i, 'NJCTC Championships'],
    [/(mountai?n|mountian) valley.*relay|mvc relay/i, 'Mountain Valley Conference Relays'],
    [/mvc novice/i, 'Mountain Valley Conference Novice Meet'],
    [/(mountai?n|mountian) valley|mvc/i, 'Mountain Valley Conference Championships'],
    [/nsaf.*meet of champ/i, 'NSAF Meet of Champions'],
    [/meet ?of champ|njsiaa moc|state meet of champ/i, 'NJSIAA Meet of Champions'],
    [/last (chance|champs)/i, 'NJSIAA Last Chance Meet', /outdoor/i, 'Last Chance Outdoor'],
    [/(non.public|np|group \d|njsiaa|state).*relay/i, 'NJSIAA Relay Championships'],
    [/section|secional/i, 'NJSIAA Sectional Championships'],
    [/njsiaa|non.public|parochial|group \d state|group state/i, 'NJSIAA Group Championships'],
    [/new balance (nationals|outdoor nationals|indoor nationals)|^indoor nationals|new nationals indoor/i, 'New Balance Nationals'],
    [/eastern (states?|champ)/i, 'Eastern States Championships'],
    [/millrose games trials/i, 'Millrose Games Trials'],
    [/mill?rose/i, 'Millrose Games'],
    [/marine corp/i, 'Marine Corps Holiday Classic'],
    [/holiday classic/i, 'Armory Holiday Classic'],
    [/hispanic/i, 'Hispanic Games'],
    [/collegiate/i, 'New Balance Collegiate Invitational'],
    [/new balance games/i, 'New Balance Games'],
    [/hall of fame|officials hof/i, 'Officials Hall of Fame Invitational', /at&t|jambar|coaches/i, 'Coaches Hall of Fame Invitational'],
    [/north ?shore/i, 'North Shore Pre-National Invitational'],
    [/cougar/i, 'Cougar Pre-National Invitational'],
    [/essex county/i, 'Essex County Season Opener'],
    [/stca season opener/i, 'STCA Season Opener'],
    [/circuit/i, 'The Circuit', /philly/i, 'The Circuit Philly', /nyc/i, 'The Circuit NYC'],
    [/purple cham.*pentath/i, 'Purple Champions Pentathlon'],
    [/purple cham/i, 'Purple Champions Invitational'],
    [/stanner/i, 'Stanner Games'],
    [/hill school/i, 'Hill School Invitational'],
    [/ed poreda sprint/i, 'Ed Poreda Sprint Night'],
    [/poreda/i, 'Ed Poreda Invitational'],
    [/bullis.*bulldog/i, 'Bullis Bulldog Invitational'],
    [/bullis.*(speed|champ|cham)/i, 'Bullis Champion Speed Invitational'],
    [/blue devil/i, 'Blue Devil Classic'],
    [/arcadia/i, 'Arcadia Invitational'],
    [/father judge/i, 'Father Judge Relays'],
    [/metuchen (relays)/i, 'Metuchen Relays'],
    [/paul (h\. )?beck/i, 'Paul H. Beck Memorial Relays'],
    [/penn relays winter/i, 'Penn Relays Winter Showcase'],
    [/penn relays/i, 'Penn Relays'],
    [/tiger inv/i, 'Tiger Invitational'],
    [/lion inv/i, 'Lion Invitational'],
    [/winner'?s circle/i, "The Winner's Circle at the Horse Farm"],
    [/night at the horse/i, 'A Night at the Horse Farm'],
    [/holmdel.*3200|3200'?s|twilight 32/i, 'Holmdel Night of 3200s'],
    [/ridge.*1600/i, 'Ridge Night of 1600s'],
    [/holmdel.*1600/i, 'Holmdel Night of 1600s'],
    [/royal rumble/i, 'Holmdel Royal Rumble'],
    [/holmdel.*ender/i, 'Holmdel Season Ender'],
    [/ridge runners/i, 'Ridge Runners Winter Invitational'],
    [/ridge.*novice/i, 'Ridge Novice Invitational'],
    [/ridge winter/i, 'Ridge Winter Invitational'],
    [/ridge inv/i, 'Ridge Invitational'],
    [/track night nyc/i, 'Track Night NYC'],
    [/ocean breeze elite/i, 'Ocean Breeze Elite Invitational'],
    [/ocean breeze inv/i, 'Ocean Breeze Invitational'],
    [/va showcase/i, 'The VA Showcase'],
    [/international showcase/i, 'New York International Showcase'],
    [/varsity classic/i, 'Varsity Classic'],
    [/metropolitan inv/i, 'NJ Metropolitan Invitational'],
    [/mid.winter/i, 'Mid-Winter Classic'],
    [/jim mitchell|john mitchell/i, 'Jim Mitchell Invitational'],
    [/leon bailey/i, 'Leon Bailey Relays'],
    [/passarelli/i, 'Tony Passarelli Relays'],
    [/wayne gardiner/i, 'Wayne Gardiner Holiday Relays'],
    [/lough/i, 'Bishop Loughlin Games'],
    [/seton hall/i, 'Seton Hall Games'],
    [/egg club/i, 'Egg Club Invitational'],
    [/crusader/i, 'Crusader Shot Put Series'],
    [/rebel (shot|throws)/i, 'Rebel Field Series'],
    [/(sjtca|south jersey track).*?(\d+)/i, 'SJTCA Winter Meet #$2'],
    [/sjtca|south jersey track/i, 'SJTCA Winter Meet'],
    [/shore track|stca inv/i, 'Shore Track Coaches Invitational'],
    [/colts neck/i, 'Colts Neck & Friends Invitational', /relays/i, 'Colts Neck Relays'],
    [/loucks/i, 'Loucks Games'],
    [/john hay/i, 'John Hay Distance Festival'],
    [/minute ?men/i, 'Minutemen Frosh/Soph Games'],
    [/metuchen frosh/i, 'Metuchen Frosh/Soph Series'],
    [/bulldog frosh/i, 'Bulldog Frosh/Soph Series'],
    [/12th rock/i, '12th Rock Throws Invitational'],
    [/red & black/i, 'Red & Black Invitational'],
    [/jav ?fest/i, 'American JavFest'],
    [/east coast/i, 'East Coast Relays', /champ/i, 'East Coast Championships'],
    [/summit relays/i, 'Summit Relays'],
    [/armory twilight/i, 'Armory Twilight'],
    [/armory (frosh|trials)/i, null],
    [/world youth/i, 'World Youth Trials'],
    [/(usatf|us) (u20|junior)/i, 'USATF U20 Championships'],
    [/usatf.*indoor|usa indoor/i, 'USATF Indoor Championships'],
    [/l.?ville|lawrence?ville|lenape/i, 'Lawrenceville Meet'],
    [/^historical/i, '']
  ];
  function tidy(list, s, plain) {
    s = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
    for (var i = 0; i < list.length; i++) {
      var r = list[i], m = s.match(r[0]);
      if (!m) continue;
      if (r[1] === null) return s;
      for (var k = 2; k < r.length; k += 2) if (r[k].test(s)) return r[k + 1];
      return r[1].replace('$2', m[2] || '');
    }
    return plain ? plain(s) : s;
  }
  // "Meet vs. X", "Meet -vs- X", "Dual Meet: X" and "Meet: UC/X/Y" all read the same way.
  function dual(s) {
    var m = s.match(/^(?:dual )?meet\s*(?:-?vs-?\.?|:)\s*(?:-\s*)?(.*)$/i);
    if (!m) return s;
    var t = m[1].replace(/\bUC\s*\/\s*/, '').split(/\s*(?:,|\/|&| and )\s*/).filter(Boolean).map(function (x) { return x.replace(/^(GL|Gov\. Livingston)$/, 'Governor Livingston').replace(/^(ALJ|Johnson)$/, 'Arthur L. Johnson').replace(/^RC$/, 'Roselle Catholic'); });
    return 'Dual Meet vs. ' + (t.length > 1 ? t.slice(0, -1).join(', ') + ' & ' + t[t.length - 1] : t[0]);
  }
  // Cross country has its own meets with the same words in them (Cougar, Ridge), so it has its own short list.
  var XC_MEETS = [
    [/catholic conf|njctc/i, 'NJCTC Championships'], [/union county conf/i, 'Union County Conference Championships'], [/union county champ/i, 'Union County Championships'],
    [/mountain valley/i, 'Mountain Valley Conference Championships'], [/meet of champ/i, 'NJSIAA Meet of Champions'], [/sectional/i, 'NJSIAA Sectional Championships'],
    [/non.?public.*state/i, 'NJSIAA Group Championships'], [/paul short/i, 'Paul Short Run'], [/running ?lane/i, 'RunningLane Championships'], [/bowdoin xc/i, 'Bowdoin XC Classic']
  ];
  function xcMeet(m) { return dual(tidy(XC_MEETS, m).replace(/^UC vs/i, 'Meet vs').replace(/^Quad Meet:/i, 'Meet:')); }
  function season(name, meet) { return meet === 'New Balance Nationals' ? 'New Balance Nationals ' + (name === 'indoor' ? 'Indoor' : 'Outdoor') : meet; }

  var COLS = '<colgroup><col class="ucrl-c-rank"><col class="ucrl-c-date"><col class="ucrl-c-who"><col class="ucrl-c-mark"><col class="ucrl-c-meet"><col class="ucrl-c-loc"></colgroup><thead><tr><th>Rank</th><th>Date</th><th>Athlete</th><th>Performance</th><th>Meet</th><th>Location</th></tr></thead>';
  // A heavier line under the last of the top ten.
  function lines(rows, s, words) { return rows.map(function (r, i) { return line(r, s, words, r[0] <= 10 && rows[i + 1] && rows[i + 1][0] > 10); }).join(''); }
  function line(r, s, words, end) {
    var meet = (s === 'xc' ? xcMeet(r[5]) : season(s, tidy(MEETS, r[5], dual))) || '—', place = (s === 'xc' ? r[6] : tidy(PLACES, r[6])) || '—', date = !r[4] || r[4] === 'N/A' ? '—' : r[4];
    return '<tr class="ucrl-data-row' + (end ? ' ucrl-ten' : '') + '" data-search="' + esc((words + ' ' + r[1] + ' ' + r[3] + ' ' + date + ' ' + meet + ' ' + place).toLowerCase()) + '"><td data-label="Rank"><span class="ucrl-rank">' + r[0] + '</span></td><td data-label="Date" class="ucrl-date">' + esc(date) + '</td><td data-label="Athlete" class="ucrl-who">' +
      (r[2] ? '<a href="/athletes/?id=' + r[2] + '">' + esc(r[1]) + '</a>' : esc(r[1])) + '</td><td data-label="Performance" class="ucrl-performance">' + esc(r[3]) + '</td><td data-label="Meet">' + esc(meet) + '</td><td data-label="Location">' + esc(place) + '</td></tr>';
  }
  function render(events, s, byClass) {
    events.forEach(function (e) { e.name = e.name.replace('Golf Course Portland', 'Golf Course, Portland'); });
    var pick = '<label class="ucrl-pick"><span>' + (s === 'xc' ? 'Course' : 'Event') + '</span><select>' + '<option value="">All ' + (s === 'xc' ? 'courses' : 'events') + '</option>' + events.map(function (e, i) { return '<option value="' + i + '">' + esc(e.name) + '</option>'; }).join('') + '</select></label>';
    return pick + '<div class="ucrl-leaderboards">' + events.map(function (e, i) {
      var body = byClass ? (e.cls || []).map(function (c) { return '<tr class="ucrl-class-divider"><td colspan="6">' + CLS[c[0]] + '</td></tr>' + lines(c[1], s, e.name + ' ' + CLS[c[0]]); }).join('') : lines(e.all || [], s, e.name);
      var old = e.old && !(events[i - 1] || {}).old ? '<div class="ucrl-relay-section-title">COURSES NO LONGER CONTESTED</div>' : '';
      return body ? old + '<div class="ucrl-list-section ucrl-filter-item" data-event="' + i + '" data-search="' + esc(e.name.toLowerCase()) + '"><h3>' + esc(e.name) + '</h3><table class="ucrl-list-table ucrl-list-table--cards ucrl-list-table--solo">' + COLS + '<tbody>' + body + '</tbody></table></div>' : '';
    }).join('') + '</div>';
  }
  var got = {};
  window.UCTop25 = {
    render: render, tidyMeet: function (m, s) { return season(s, tidy(MEETS, m, dual)); }, tidyPlace: function (p) { return tidy(PLACES, p); },
    load: function (s, g, byClass) {
      var k = s + g;
      got[k] = got[k] || fetch(API + '?s=' + s + '&g=' + g).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .catch(function () { return fetch('/top25-data/' + k + '.json').then(function (r) { return r.json(); }).then(function (j) { if (!j) throw new Error('no copy'); return j; }); }) // copy from the last site build
        .catch(function (e) { delete got[k]; throw e; });
      return got[k].then(function (j) { return render(j, s, byClass); });
    }
  };
  document.addEventListener('change', function (ev) {
    var sel = ev.target; if (!sel.closest || !sel.closest('.ucrl-pick')) return;
    var panel = sel.closest('.ucrl-panel') || document;
    Array.prototype.forEach.call(panel.querySelectorAll('.ucrl-list-section[data-event]'), function (x) { x.hidden = sel.value !== '' && x.getAttribute('data-event') !== sel.value; });
    Array.prototype.forEach.call(panel.querySelectorAll('.ucrl-relay-section-title'), function (x) { x.hidden = sel.value !== ''; });
  });
}());
