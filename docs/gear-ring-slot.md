# 반지 장착 칸 확인

클라이언트 1.19.0, 테이블 133 기준. **확인한 장착 화면에서는 장비의 부위를 요청에 그대로 넣는다.** 이벤트 반지가 양쪽에 장착된다는 사용자 관찰을 설명할 별도 조건은 찾지 못했다. 서버의 허용 여부와 실제 게임 동작은 독립적으로 검증하지 않았다.

| GearTable 장비 | 반지1 Ring | 반지2 Ring2 |
| --- | --- | --- |
| 파티 던전 110001~110004 | 기본 요청 | 교차 미확인 |
| 파티 던전 111001~111004 | 교차 미확인 | 기본 요청 |
| 이벤트 100000001~100000005 | 기본 요청·사용자 관찰 | 사용자 관찰, 코드 근거 미확인 |

## 장착 경로

아래 위치는 GameAssembly.dll RVA다. 비동기 함수는 MoveNext 기준이다. C1Shared.GearPartType 열거값은 Ring 10, Ring2 14다. GearData.get_PartType(0x7FEF720)은 객체의 +0x2C를 읽는다.

- GearEquipPresetContent.SelectEquipableGearSlotIndexAsync(0x6DC42AD~0x6DC42C4)는 선택한 장비 슬롯 번호를 +0xA8에, GearData.PartType을 화면의 _showGearPartType(+0xA0)에 저장한다. InitEquipableGearGachaResultPanelAsync의 b__5(0x6DAB31D~0x6DAB33B)는 이 부위를 장착 버튼 콜백에 넘긴다. OnClickGearEquipButtonAsync(0x6DBF611~0x6DBF632)와 EquipGearAsync(0x6DB2AFC~0x6DB2B1B)를 거쳐 요청한다.
- GearGachaResultPopupContent.EquipGearAsync(0x6DFEC7D~0x6DFEC85)도 전달받은 부위를 요청한다. GearQuickEquipPopupContent의 OnClickQuickEquipButtonAsync(0x6C10824~0x6C108B0)는 +0x2C에서 읽은 부위를 그대로 넘긴다.
- GearGachaResultPopupContent.RequestEquipGearsAsync(0x6E0BFA0)는 +0x2BA에서 IGearSlotExtension.IsUsableGearEquipAsync(0x7E3CC80)를 호출한다. 인수는 userModels, tableManager, gearPartType이며 뽑기 레벨과 미션 상태를 조회한다. +0x331~+0x341에서는 GearEquip.Request에 PresetIndex, PartType, GearSlotIndex를 기록한다. 빠른 장착의 별도 RequestEquipGearsAsync(0x6C11CE0 +0x146~+0x153)도 같은 세 필드를 쓴다.
- 위 경로에서 이벤트 코드, 인덱스 범위, FollowPlayerLevel에 따른 부위 교체나 Ring 전체를 Ring2로 허용하는 분기는 확인하지 못했다. 요청의 GearSlotIndex는 장비 인스턴스를 가리킨다. 프리셋별 장착 조회(0x6DB389B, IsEquippedGearByPresetIndexExt)는 있으나 같은 GearIndex의 서로 다른 장비 두 개를 차단하는지는 미확인이다.

## 목록과 이름

- GearEquipPresetContent.GetVisualizableGearSlotIndices(0x6D88190 +0x24D)가 호출하는 IsVisualizableGear(0x6D88570 +0x137~+0x175)는 GearData.PartType이 SelectedGearPartTypes에 포함되는지 검사한다. 이 필터에서 두 부위를 합치는 처리는 보이지 않는다. 장착 칸 클릭 처리 OnClickSelectEquippedGearButtonAsync(0x6DADC2C~0x6DADCDD)는 표시 중인 부위와 같으면 반환하고 다르면 SelectEquippedGearSlotAsync를 호출한다. 이 비교는 화면 선택용이며 칸을 누르면 목록 필터까지 자동으로 바뀌는지는 미확인이다.
- docs/viper/client/gear-options-source.json의 GearPartTypeTable에서 Ring과 Ring2의 아이콘은 같지만 RequireMissionIndex는 각각 9900004·9900009, FilterSortOrder는 9·10이다.
- 같은 파일의 GearNameTable에서 GEAR_PARTYDUNGEON_4_1~4는 성별·직업 공통 GEARNAME_10000005이며 GearTable의 설명 키는 GEAR_NAME_RING2_DESC다. GEAR_PARTYDUNGEON_1_1은 GEARNAME_10000001, 나머지 1_2~4는 GEARNAME_10000002, GEAR_EVENTRING_1_1~5는 GEARNAME_01114305다. 한국어 번역 문자열과 화면 조합 경로가 확인되지 않아 ‘반지2’가 장비 고유 이름에 포함되는지 별도 부위 표기인지는 미확인이다.
