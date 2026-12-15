"""Export original UI sprites and resolve the calculator's IDs against a local client snapshot."""
from collections import Counter, defaultdict
from hashlib import sha256
import argparse
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
CLIENT = ROOT / 'docs' / 'viper' / 'client'
WEB = ROOT / 'public' / 'maple'


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write(name, obj):
    (WEB / name).write_text(json.dumps(obj, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


def build(game):
    import UnityPy

    src = read(CLIENT / 'progression-source.json')
    version = src['version']
    base = game / 'AssetPackages'
    bundle = base / 'table' / 'tables_assets_all.bundle'
    if sha256(bundle.read_bytes()).hexdigest() != version['bundleSha256']:
        raise ValueError('Local bundle and progression-source.json are different versions')
    WEB.mkdir(parents=True, exist_ok=True)
    paths = defaultdict(dict)
    requested = defaultdict(set)
    groups = {'supporter':'companions', 'artifact':'relics', 'skillicon':'skills',
              'gear':'gear', 'weapon':'weapons', 'item':'items', 'm1itemcomponent':'parts',
              'm1herojourney':'journey', 'illust':'illustrations', 'portrait':'portraits'}
    for row in src['GearPartTypeTable'] + src['GearScrollTable'] + src['GearInscriptionScrollTable']:
        atlas, sprite = row['IconPath'].split(':')
        requested[atlas.lower()].add(sprite)
    for row in src['GearTable']:
        for key, value in row.items():
            if key.endswith('GearIconPath'):
                requested['gear'].add(value.split(':')[1])
    for row in src['WeaponTable']:
        requested['weapon'].add(row['Model'])
    for row in src['ItemTable']:
        atlas, sprite = row['IconPath'].split(':')
        requested[atlas.lower()].add(sprite)
    for row in src['SupporterTable']:
        requested['illust'].add(row['IllustPath'].split(':')[1])
        for gender in ('Male', 'Female'):
            requested['portrait'].add('Portrait_' + row['IconPath'].split(':')[1] + '_' + gender)
    gender_by_job = {row['IconPath'].split(':')[1]:row['GenderType'] for row in src['SupporterTable']
                     if row['GradeType'] != 'Grade1'}
    for row in src['SkillTable']:
        atlas, sprite = row['SkillIconPath'].split(':')
        requested[atlas.lower()].add(sprite)
    for row in src['JourneyStepTable']:
        requested['m1herojourney'].add(row['BossPortraitImagePath'].split(':')[1])
    requested['item'].update(['ICON_GOLD','FREEDIA','PAYDIA'])
    # Keep native RGBA dimensions and packing as decoded by UnityPy.
    saved = set()
    alternate_gear = defaultdict(list)
    signatures = {}
    for file in sorted((base / 'default').rglob('*.spriteatlasv2.bundle')):
        atlas = file.name.split('.')[0].split('__p')[0]
        if atlas not in groups:
            continue
        env = UnityPy.load(str(file))
        folder = groups[atlas]
        (WEB / folder).mkdir(exist_ok=True)
        sprites = [obj.read() for obj in env.objects if obj.type.name == 'Sprite']
        sprites.sort(key=lambda x: x.m_Rect.width * x.m_Rect.height, reverse=True)
        for sprite in sprites:
            key = sprite.m_Name
            if atlas not in ('skillicon', 'artifact', 'supporter') and key not in requested[atlas]:
                continue
            assert re.fullmatch(r'[\w-]+', key), key
            name = f'{folder}/{key}.png'
            pic = sprite.image
            assert pic.width and pic.height and pic.getbbox(), name
            signature = (pic.size, sha256(pic.tobytes()).digest())
            if name.casefold() in saved:
                if signature == signatures[name]:
                    continue
                assert atlas == 'gear', name
                name = f'{folder}/{key}-alt{len(alternate_gear[key])+1}.png'
                alternate_gear[key].append('/maple/' + name)
            signatures[name] = signature
            pic.save(WEB / name, format='PNG')
            saved.add(name.casefold())
            paths[atlas].setdefault(key, '/maple/' + name)
    print('PNG', len(saved), {k:len(v) for k,v in paths.items()})

    def icon(ref):
        atlas, item = ref.split(':')
        if atlas == 'Portrait':
            item += '_' + gender_by_job[item.removeprefix('Portrait_')]
        return paths[atlas.split('/')[-1].lower()][item]

    icons = {'version':version, 'portraits':paths['portrait']}
    rows = read(ROOT / 'src' / 'data' / 'companions.json')
    grade = ['노말','레어','에픽','유니크','레전드리']
    keyed = {(v['job'].replace('-', '').lower(), v['grade']): v['id'] for v in rows}
    icons['companions'], icons['companionSlots'], icons['companionArt'], icons['supporters'] = {}, {}, {}, {}
    for v in src['SupporterTable']:
        job = v['IconPath'].split(':')[1].lower()
        key = keyed[job, grade[int(v['GradeType'][5:])-1]]
        icons['companions'][key] = icon(v['IconPath'])
        icons['companionSlots'][key] = icon(v['SlotPath'])
        icons['companionArt'][key] = icon(v['IllustPath'])
        icons['supporters'][str(v['SupporterIndex'])] = icon(v['IconPath'])
    assert set(icons['companions']) == {v['id'] for v in rows}

    # Pair the local box order with the numeric IDs, and check every current app key and grade.
    table = (ROOT/'docs/now/소환-유물_상자.md').read_text('utf8').split('### 유물 상자\n',1)[1].split('\n###',1)[0]
    names = re.findall(r'^\| (.+?) \| [\d.]+% \|', table, re.M)
    grades = {v['name']:v['grade'] for v in read(ROOT/'src/data/relics.json')}
    assert len(names) == len(grades) == len(src['ArtifactTable']) and set(names) == set(grades)
    icons['relics'], icons['artifacts'] = {}, {}
    for v, name in zip(sorted(src['ArtifactTable'], key=lambda a:a['Index']), names, strict=True):
        assert grade[int(v['GradeType'][5:])-1] == grades[name]
        icons['relics'][name] = icons['artifacts'][str(v['Index'])] = icon(v['IconPath'])

    icons['skills'] = {n:url for n,url in paths['skillicon'].items() if n.isdecimal()}
    icons['skillSprites'] = paths['skillicon']
    for v in src['SkillTable']:
        icons['skills'][str(v['SkillIndex'])] = icon(v['SkillIconPath'])
    for v in read(CLIENT/'skills.json')['HeroSkillTable']:
        assert str(v['SkillIndex']) in icons['skills'], v
    icons['parts'] = {v['PartType']:icon(v['IconPath']) for v in src['GearPartTypeTable']}
    icons['gear'], icons['gearCodes'] = {}, {}
    equipment = []
    for v in src['GearTable']:
        variants = {k.removesuffix('GearIconPath'):icon(value) for k,value in v.items() if k.endswith('GearIconPath')}
        default = variants.get('MalePirate', icons['parts'][v['PartType']])
        icons['gear'][str(v['GearIndex'])] = icons['gearCodes'][v['GearCode']] = default
        equipment.append(dict(id=v['GearIndex'], code=v['GearCode'], part=v['PartType'], grade=v['ItemGradeType'],
                              tier=v['Tier'], fallback=not variants, variants=variants))
    icons['weapons'] = {}
    icons['weaponSprites'] = paths['weapon']
    item_paths = {v['ItemCode']:v['IconPath'] for v in src['ItemTable']}
    weapons = []
    for v in src['WeaponTable']:
        code = v['WeaponItemCode']
        try:
            url = icon(item_paths[code])
            source = 'item'
        except KeyError:
            url = paths['weapon'][v['Model']]
            source = 'model'
        icons['weapons'][code] = url
        weapons.append(dict(code=code, hero=v['EquipableCreatureIndex'], grade=v['GradeType'],
                            tier=v['TierType'], source=source, icon=url, modelIcon=paths['weapon'][v['Model']]))
    icons['items'] = {k:icon(path) for k,path in item_paths.items()
                      if path.startswith('Item:') and path.split(':')[1] in paths['item']}
    icons['items'].update(Gold=icon('Item:ICON_GOLD'),FreeDia=icon('Item:FREEDIA'),PayDia=icon('Item:PAYDIA'))
    icons['scrolls'] = {str(v['Index']):icon(v['IconPath']) for v in src['GearScrollTable']}
    icons['inscriptions'] = {str(v['Index']):icon(v['IconPath']) for v in src['GearInscriptionScrollTable']}
    icons['journey'] = {str(v['JourneyStepIndex']):icon(v['BossPortraitImagePath']) for v in src['JourneyStepTable']}
    for k in ('MAGIC_SCROLL','MIRACLE_CUBE','SCROLL_STARFORCE','JOURNEY_COIN','Gold'):
        assert k in icons['items']
    for category, lookup in icons.items():
        if category != 'version':
            assert all((ROOT / 'public' / url.lstrip('/')).is_file() for url in lookup.values())
    write('icons.json', icons)
    write('equipment.json', dict(version=version, gear=equipment, weapons=weapons, alternateGear=alternate_gear))
    print('mapped', {k:len(v) for k,v in icons.items() if k!='version'})
    print('gear fallbacks',sum(r['fallback'] for r in equipment), 'weapon sources',dict(Counter(r['source'] for r in weapons)))


if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('--game', type=Path, default=Path(r'C:\Nexon\MapleIdleRPG'))
    build(cli.parse_args().game)
