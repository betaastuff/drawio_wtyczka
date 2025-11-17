(function() {
    var HARDWARE_JSON_URL = 'hardware.json';
    var ENTITIES_JSON_URL = 'builtinEntities 1.json';
    var hardwareData = {};
    var entityIDs = [];
    var mapData = [];
    var MAP_WIDTH = 1920;
    var MAP_HEIGHT = 1080;

    function IconMapperPlugin(ui) {
        this.ui = ui;
        this.init();
    }

    IconMapperPlugin.prototype.init = function() {
        var self = this;
        Promise.all([
            self.loadJson(HARDWARE_JSON_URL),
                    self.loadJson(ENTITIES_JSON_URL)
        ]).then(function(results) {
            hardwareData = results[0] || {};
            var entities = results[1] || [];
            entityIDs = self.extractHtmlIds(entities);
            self.createSidebarPanel();
        }).catch(function(error) {
            ui.alert('Błąd ładowania JSON: ' + error.message);
        });
    };

    IconMapperPlugin.prototype.loadJson = function(url) {
        return new Promise(function(resolve, reject) {
            var req = new XMLHttpRequest();
            req.open('GET', url, true);
            req.responseType = 'json';
            req.onload = function() {
                if (req.status === 200) {
                    resolve(req.response);
                } else {
                    reject(new Error('Failed to load JSON from ' + url));
                }
            };
            req.onerror = function() {
                reject(new Error('Network error loading JSON from ' + url));
            };
            req.send();
        });
    };

    IconMapperPlugin.prototype.extractHtmlIds = function(entities) {
        // Obowiązkowa uwaga: Dostosować do struktury 'builtinEntities 1.json'
        if (Array.isArray(entities) && typeof entities[0] === 'string') {
            return entities;
        } else if (Array.isArray(entities) && typeof entities[0] === 'object' && entities[0].id) {
            return entities.map(function(e) { return e.id; });
        } else if (typeof entities === 'object' && !Array.isArray(entities)) {
            return Object.keys(entities);
        }
        return [];
    };

    IconMapperPlugin.prototype.createSidebarPanel = function() {
        var div = document.createElement('div');
        div.style.padding = '10px';

        var createSelect = function(label, options, id) {
            var wrapper = document.createElement('div');
            var labelEl = document.createElement('label');
            labelEl.innerHTML = label + ': ';
            var selectEl = document.createElement('select');
            selectEl.id = id;
            options.forEach(function(opt) {
                var optionEl = document.createElement('option');
                optionEl.value = opt;
                optionEl.textContent = opt;
                selectEl.appendChild(optionEl);
            });
            wrapper.appendChild(labelEl);
            wrapper.appendChild(selectEl);
            return wrapper;
        };

        var createInput = function(label, type, id, defaultValue) {
            var wrapper = document.createElement('div');
            var labelEl = document.createElement('label');
            labelEl.innerHTML = label + ': ';
            var inputEl = document.createElement('input');
            inputEl.type = type;
            inputEl.id = id;
            if (defaultValue !== undefined) inputEl.value = defaultValue;
            wrapper.appendChild(labelEl);
            wrapper.appendChild(inputEl);
            return wrapper;
        };

        var createCheckbox = function(label, id, checked) {
            var wrapper = document.createElement('div');
            var labelEl = document.createElement('label');
            var checkboxEl = document.createElement('input');
            checkboxEl.type = 'checkbox';
            checkboxEl.id = id;
            checkboxEl.checked = checked || false;
            labelEl.appendChild(checkboxEl);
            labelEl.appendChild(document.createTextNode(' ' + label));
            wrapper.appendChild(labelEl);
            return wrapper;
        };

        var iconNames = Object.keys(hardwareData);
        div.innerHTML = '<h2>Mapowanie Ikon</h2>';

        var iconSelectWrapper = createSelect('Ikona', iconNames, 'icon-select');
        div.appendChild(iconSelectWrapper);

        var versionOptions = iconNames.length > 0 ? (hardwareData[iconNames[0]].versions || ['1.0']) : [];
        var versionSelectWrapper = createSelect('Wersja', versionOptions, 'version-select');
        div.appendChild(versionSelectWrapper);

        var iconSelect = iconSelectWrapper.querySelector('#icon-select');
        var versionSelect = versionSelectWrapper.querySelector('#version-select');
        iconSelect.onchange = function() {
            var selectedIcon = iconSelect.value;
            var newVersions = hardwareData[selectedIcon].versions || ['1.0'];
            versionSelect.innerHTML = '';
            newVersions.forEach(function(v) {
                var optionEl = document.createElement('option');
                optionEl.value = v;
                optionEl.textContent = v;
                versionSelect.appendChild(optionEl);
            });
        };

        div.appendChild(createSelect('HTML ID', entityIDs, 'html-id-select'));
        div.appendChild(createInput('Display name', 'text', 'display-name-input', ''));
        div.appendChild(createInput('Entity parameter', 'text', 'entity-param-input', ''));
        div.appendChild(createInput('zIndex', 'number', 'z-index-input', '0'));
        div.appendChild(createCheckbox('Interactive', 'interactive-checkbox', true));
        div.appendChild(createCheckbox('Visibility', 'visibility-checkbox', true));

        var addButton = document.createElement('button');
        addButton.innerHTML = 'Dodaj zaznaczoną ikonę do mapy';
        addButton.onclick = self.addIconToMap.bind(self);
        div.appendChild(addButton);

        var exportButton = document.createElement('button');
        exportButton.innerHTML = 'Eksportuj Mapę (.json)';
        exportButton.onclick = self.exportMapJson.bind(self);
        div.appendChild(exportButton);

        ui.sidebar.add('Icon Mapper', div, true);
    };

    IconMapperPlugin.prototype.addIconToMap = function() {
        var ui = this.ui;
        var graph = ui.editor.graph;
        var cell = graph.getSelectionCell();

        if (!cell || !cell.geometry) {
            ui.alert('Proszę zaznaczyć ikonę/kształt na mapie.');
            return;
        }

        var selectedIcon = document.getElementById('icon-select').value;
        var selectedVersion = document.getElementById('version-select').value;
        var htmlId = document.getElementById('html-id-select').value;
        var displayName = document.getElementById('display-name-input').value;
        var entityParam = document.getElementById('entity-param-input').value;
        var zIndex = parseInt(document.getElementById('z-index-input').value) || 0;
        var interactive = document.getElementById('interactive-checkbox').checked;
        var visibility = document.getElementById('visibility-checkbox').checked;

        var x_rel = Math.round((cell.geometry.x / MAP_WIDTH) * 1000) / 1000;
        var y_rel = Math.round((cell.geometry.y / MAP_HEIGHT) * 1000) / 1000;

        var mapItem = {
            html_id: htmlId,
            display_name: displayName || selectedIcon,
            entity_parameter: entityParam,
            icon: selectedIcon,
            version: selectedVersion,
            position: {
                x: x_rel,
                y: y_rel
            },
            params: {
                zIndex: zIndex,
                interactive: interactive,
                visibility: visibility
            }
        };

        mapData.push(mapItem);
        ui.alert('Ikona "' + displayName + '" dodana do mapy!');
    };

    IconMapperPlugin.prototype.exportMapJson = function() {
        var ui = this.ui;
        if (mapData.length === 0) {
            ui.alert('Mapa jest pusta.');
            return;
        }

        var finalJson = {
            map_name: ui.editor.getGraphFilename().replace('.drawio', '').replace('.xml', ''),
 resolution: {
     width: MAP_WIDTH,
     height: MAP_HEIGHT
 },
 elements: mapData
        };

        var jsonStr = JSON.stringify(finalJson, null, 2);
        var filename = finalJson.map_name + '_map.json';
        var blob = new Blob([jsonStr], {type: 'application/json'});
        ui.saveData(filename, blob, 'json');

        mapData = [];
        ui.alert('Pomyślnie wyeksportowano mapę. Dane zostały zresetowane.');
    };

    window.Draw.loadPlugin(function(ui) {
        new IconMapperPlugin(ui);
    });
})();
