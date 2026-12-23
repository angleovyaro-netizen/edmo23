window.TASKS_M3 = [
 {
  "id": "m3t1",
  "num": "3.1",
  "title": "Импорт пользователей в домен скриптом import.sh",
  "nodes": ["BR-SRV", "HQ-CLI"],
  "desc": "Скрипт принимает путь к csv первым аргументом (bash /root/import.sh /root/users.csv). Проверка входа импортированного пользователя выполняется на клиенте HQ-CLI.",
  "blocks": [
   {"title": "Смонтировать ISO и скопировать скрипт с данными", "node": "BR-SRV", "code": "mount /dev/sr0 /mnt 2>/dev/null || true\nls -l /mnt/\nhead -5 /mnt/users.csv\ncat /mnt/import.sh\ncp /mnt/import.sh /mnt/users.csv /root/"},
   {"title": "Убрать CRLF и выполнить импорт с передачей пути к CSV", "node": "BR-SRV", "code": "cd /root\nsed -i 's/\\r$//' /root/users.csv /root/import.sh\nbash /root/import.sh /root/users.csv"},
   {"title": "Проверить объекты в AD", "node": "BR-SRV", "code": "samba-tool ou list\nsamba-tool user list | tail -20\nsamba-tool group list | tail -10"},
   {"title": "Проверить вход импортированного пользователя на клиенте", "node": "HQ-CLI", "code": "kinit Administrator@{{REALM}}\nklist\nid noah.house\nsu - noah.house -c 'id'"}
  ],
  "checks": [
   {"node": "BR-SRV", "note": "атрибуты перенесены", "code": "samba-tool user show noah.house | head -15"},
   {"node": "HQ-CLI", "note": "SSSD видит пользователя", "code": "getent passwd noah.house"}
  ]
 },
 {
  "id": "m3t2",
  "num": "3.2",
  "title": "Обратный прокси-сервер nginx на ISP",
  "nodes": ["ISP", "BR-SRV"],
  "desc": "web.au-team.irpo → веб-приложение на HQ-SRV, docker.au-team.irpo → testapp в Docker на BR-SRV.",
  "blocks": [
   {"title": "Установить nginx и создать конфиг", "node": "ISP", "code": "apt-get install -y nginx\ncat > /etc/nginx/sites-available.d/default.conf <<'EOF'\nserver {\n    listen 80;\n    server_name web.{{DOMAIN}};\n    location / {\n        proxy_pass http://{{HQ_RTR_WAN.ip}}:8080;\n        proxy_set_header Host $host;\n    }\n}\nserver {\n    listen 80;\n    server_name docker.{{DOMAIN}};\n    location / {\n        proxy_pass http://{{BR_RTR_WAN.ip}}:8080;\n        proxy_set_header Host $host;\n    }\n}\nEOF\nln -sf /etc/nginx/sites-available.d/default.conf /etc/nginx/sites-enabled.d/\nnginx -t && systemctl enable --now nginx"},
   {"title": "Добавить A-записи web и docker в DNS на BR-SRV", "node": "BR-SRV", "code": "samba-tool dns add 127.0.0.1 {{DOMAIN}} web A {{ISP_HQ.ip}} -U Administrator%{{PASS}}\nsamba-tool dns add 127.0.0.1 {{DOMAIN}} docker A {{ISP_HQ.ip}} -U Administrator%{{PASS}}"}
  ],
  "checks": [
   {"node": "ISP", "note": "nginx слушает 80", "code": "ss -tlnp | grep :80"},
   {"node": "HQ-CLI", "note": "ответ от обоих сайтов", "code": "curl -sI http://web.{{DOMAIN}}/ | head -1; curl -sI http://docker.{{DOMAIN}}/ | head -1"}
  ]
 },
 {
  "id": "m3t3",
  "num": "3.3",
  "title": "Web-based аутентификация на ISP для web.au-team.irpo",
  "nodes": ["ISP"],
  "desc": "Логин WEB, пароль из условия; файл /etc/nginx/.htpasswd с правами 644.",
  "blocks": [
   {"title": "Создать пользователя WEB и выставить права на .htpasswd", "node": "ISP", "code": "apt-get install -y apache2-base\nhtpasswd -bc /etc/nginx/.htpasswd WEB '{{PASS}}'\nchmod 644 /etc/nginx/.htpasswd\ncat /etc/nginx/.htpasswd"},
   {"title": "Включить auth_basic в конфиге web.{{DOMAIN}}", "node": "ISP", "code": "sed -i '/server_name.*web\\.{{DOMAIN}}/,/location \\// s|location / {|location / {\\n        auth_basic \"Authorized access\";\\n        auth_basic_user_file /etc/nginx/.htpasswd;|' /etc/nginx/sites-available.d/default.conf\nnginx -t && systemctl restart nginx"}
  ],
  "checks": [
   {"node": "HQ-CLI", "note": "401 без пароля и 200 с паролем", "code": "curl -sI http://web.{{DOMAIN}}/ | head -1; curl -s -u WEB:{{PASS}} -o /dev/null -w '%{http_code}\\n' http://web.{{DOMAIN}}/"}
  ]
 },
 {
  "id": "m3t4",
  "num": "3.4",
  "title": "Центр сертификации на HQ-SRV: ГОСТ-сертификаты и https",
  "nodes": ["HQ-SRV", "ISP", "HQ-CLI"],
  "desc": "ГОСТ-сертификаты на 30 дней, openssl-gost-engine на HQ-SRV/ISP/HQ-CLI, КриптоПро CSP 5 и включение ГОСТ в Яндекс Браузере.",
  "blocks": [
   {"title": "Установить и включить поддержку ГОСТ в OpenSSL", "node": "HQ-SRV", "code": "apt-get update && apt-get install -y openssl openssl-gost-engine\ncontrol openssl-gost enabled\nopenssl engine -t gost"},
   {"title": "Ключ и сертификат ЦС (CN = au-team Root CA)", "node": "HQ-SRV", "code": "mkdir -p /etc/pki/gost && cd /etc/pki/gost\nopenssl genpkey -algorithm gost2012_256 -pkeyopt paramset:TCB -out ca.key\nopenssl req -new -x509 -md_gost12_256 -days 90 -key ca.key -out ca.crt -subj '/C=RU/CN=au-team Root CA'\nopenssl x509 -in ca.crt -noout -subject -dates"},
   {"title": "Сертификаты на 30 дней для web и docker", "node": "HQ-SRV", "code": "cd /etc/pki/gost\nopenssl genpkey -algorithm gost2012_256 -pkeyopt paramset:A -out web.{{DOMAIN}}.key\nopenssl req -new -md_gost12_256 -key web.{{DOMAIN}}.key -out web.{{DOMAIN}}.csr -subj '/C=RU/CN=web.{{DOMAIN}}'\nopenssl x509 -req -in web.{{DOMAIN}}.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out web.{{DOMAIN}}.crt -days 30\nopenssl genpkey -algorithm gost2012_256 -pkeyopt paramset:A -out docker.{{DOMAIN}}.key\nopenssl req -new -md_gost12_256 -key docker.{{DOMAIN}}.key -out docker.{{DOMAIN}}.csr -subj '/C=RU/CN=docker.{{DOMAIN}}'\nopenssl x509 -req -in docker.{{DOMAIN}}.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out docker.{{DOMAIN}}.crt -days 30"},
   {"title": "Подготовить SSH и ГОСТ на ISP и скопировать сертификаты", "node": "ISP", "code": "apt-get update && apt-get install -y openssl openssl-gost-engine\ncontrol openssl-gost enabled\nsed -i 's/^#PermitRootLogin.*/PermitRootLogin yes/' /etc/openssh/sshd_config\nsystemctl enable --now sshd\n# Затем с HQ-SRV: scp /etc/pki/gost/*.key /etc/pki/gost/*.crt root@{{ISP_HQ.ip}}:/etc/nginx/"},
   {"title": "Настроить HTTPS с ГОСТ и редирект с 80 порта на ISP", "node": "ISP", "code": "cat > /etc/nginx/sites-available.d/default.conf <<'EOF'\nserver {\n    listen 80;\n    server_name web.{{DOMAIN}} docker.{{DOMAIN}};\n    return 301 https://$host$request_uri;\n}\nserver {\n    listen 443 ssl;\n    server_name web.{{DOMAIN}};\n    ssl_certificate /etc/nginx/web.{{DOMAIN}}.crt;\n    ssl_certificate_key /etc/nginx/web.{{DOMAIN}}.key;\n    ssl_ciphers GOST2012-KUZNYECHIK-KUZNYECHIKOMAC;\n    ssl_protocols TLSv1.2;\n    ssl_prefer_server_ciphers on;\n    location / {\n        proxy_pass http://{{HQ_RTR_WAN.ip}}:8080;\n        auth_basic 'Authorized access';\n        auth_basic_user_file /etc/nginx/.htpasswd;\n    }\n}\nserver {\n    listen 443 ssl;\n    server_name docker.{{DOMAIN}};\n    ssl_certificate /etc/nginx/docker.{{DOMAIN}}.crt;\n    ssl_certificate_key /etc/nginx/docker.{{DOMAIN}}.key;\n    ssl_ciphers GOST2012-KUZNYECHIK-KUZNYECHIKOMAC;\n    ssl_protocols TLSv1.2;\n    ssl_prefer_server_ciphers on;\n    location / {\n        proxy_pass http://{{BR_RTR_WAN.ip}}:8080;\n    }\n}\nEOF\nnginx -t && systemctl restart nginx"},
   {"title": "Установить ГОСТ, КриптоПро CSP 5 и доверие к ca.crt на HQ-CLI", "node": "HQ-CLI", "code": "apt-get update && apt-get install -y openssl openssl-gost-engine newt52\ncontrol openssl-gost enabled\nscp root@{{ISP_HQ.ip}}:/etc/nginx/ca.crt /etc/pki/ca-trust/source/anchors/\nupdate-ca-trust\nscp -P {{SSH_PORT}} sshuser@{{HQ_SRV.ip}}:/mnt/Cryptopro-linux-amd64.tgz /tmp/\ntar xzf /tmp/Cryptopro-linux-amd64.tgz -C /tmp/\nbash /tmp/linux-amd64*/install_gui.sh\n/opt/cprocsp/bin/amd64/certmgr -install -store mRoot -file /etc/pki/ca-trust/source/anchors/ca.crt\nsu - user -c '/opt/cprocsp/bin/amd64/certmgr -install -store uRoot -file /etc/pki/ca-trust/source/anchors/ca.crt'"},
   {"title": "Включить ГОСТ в Яндекс Браузере и открыть сайты", "node": "HQ-CLI", "code": "# В Яндекс Браузере: Настройки (Settings) → Системные (System)\n# Включить: Connect to sites that use State Standard (GOST) encryption\n# Перезапустить браузер и открыть https://web.{{DOMAIN}} и https://docker.{{DOMAIN}}", "manual": true}
  ],
  "checks": [
   {"node": "HQ-CLI", "note": "Verify return code: 0 (ok)", "code": "echo | openssl s_client -connect {{ISP_HQ.ip}}:443 -servername web.{{DOMAIN}} -cipher GOST2012-KUZNYECHIK-KUZNYECHIKOMAC 2>&1 | grep -E 'Protocol|Cipher|Verify return code'"}
  ]
 },
 {
  "id": "m3t5",
  "num": "3.5",
  "title": "atop на HQ-SRV: сбор с интервалом 7 минут",
  "nodes": ["HQ-SRV"],
  "desc": "В ALT Linux p11 параметры atop задаются в /etc/default/atop (LOGINTERVAL=420, LOGOPTS='-a').",
  "blocks": [
   {"title": "Установить atop и задать интервал 420 в /etc/default/atop", "node": "HQ-SRV", "code": "apt-get install -y atop\ncat > /etc/default/atop <<'EOF'\nLOGOPTS='-a'\nLOGINTERVAL=420\nLOGGENERATIONS=28\nLOGPATH=/var/log/atop\nEOF\nsystemctl enable --now atop && systemctl restart atop\nps aux | grep '[a]top'"}
  ],
  "checks": [
   {"node": "HQ-SRV", "note": "ключ -a и интервал 420", "code": "ps aux | grep '[a]top'"}
  ]
 },
 {
  "id": "m3t6",
  "num": "3.6",
  "title": "Принт-сервер CUPS: виртуальный PDF-принтер",
  "nodes": ["HQ-SRV", "HQ-CLI"],
  "desc": "На HQ-SRV публикуется Cups-PDF, на HQ-CLI подключается как HQ-PDF по умолчанию.",
  "blocks": [
   {"title": "Установить и настроить CUPS-PDF на сервере", "node": "HQ-SRV", "code": "apt-get update && apt-get install -y cups cups-pdf\nsystemctl enable --now cups\ncupsctl --remote-any --share-printers\nlpadmin -p Cups-PDF -E -o printer-is-shared=true\nlpstat -p -d"},
   {"title": "Подключить сетевой принтер на клиенте и сделать по умолчанию", "node": "HQ-CLI", "code": "apt-get install -y cups\nsystemctl enable --now cups\nlpadmin -x Cups-PDF 2>/dev/null || true\nlpadmin -p HQ-PDF -v ipp://hq-srv.{{DOMAIN}}:631/printers/Cups-PDF -m everywhere -E\nlpadmin -d HQ-PDF\nlpstat -p -d\necho 'Test print from hq-cli' | lp -d HQ-PDF"}
  ],
  "checks": [
   {"node": "HQ-CLI", "note": "system default destination: HQ-PDF", "code": "lpstat -d"},
   {"node": "HQ-SRV", "note": "stdin.pdf в /var/spool/cups-pdf/ANONYMOUS/", "code": "ls -lh /var/spool/cups-pdf/ANONYMOUS/"}
  ]
 },
 {
  "id": "m3t7",
  "num": "3.7",
  "title": "Инвентаризация HQ-SRV и HQ-CLI ansible-плейбуком",
  "nodes": ["BR-SRV"],
  "desc": "Плейбук get_hostname_address.yml пишет отчёты в /etc/ansible/PC-INFO/hq-srv.yml и hq-cli.yml.",
  "blocks": [
   {"title": "Взять заготовку из ISO и настроить плейбук", "node": "BR-SRV", "code": "mount /dev/sr0 /mnt 2>/dev/null || true\ncp /mnt/playbook/*.yml /etc/ansible/ 2>/dev/null || true\ncat > /etc/ansible/get_hostname_address.yml <<'EOF'\n- name: Get_hostname\n  hosts: hq-srv.{{DOMAIN}},hq-cli.{{DOMAIN}}\n  tasks:\n    - name: Save hostname ip\n      copy:\n        dest: /etc/ansible/PC-INFO/{{ '{{' }} ansible_hostname {{ '}}' }}.yml\n        content: |\n          Hostname: {{ '{{' }} ansible_hostname {{ '}}' }}\n          IP_Address: {{ '{{' }} ansible_default_ipv4.address {{ '}}' }}\n      delegate_to: localhost\nEOF"},
   {"title": "Создать каталог отчётов и выполнить", "node": "BR-SRV", "code": "mkdir -p /etc/ansible/PC-INFO\ncd /etc/ansible && ansible-playbook get_hostname_address.yml\nhead /etc/ansible/PC-INFO/*.yml"}
  ],
  "checks": [
   {"node": "BR-SRV", "note": "hq-srv.yml и hq-cli.yml", "code": "ls -l /etc/ansible/PC-INFO/"}
  ]
 },
 {
  "id": "m3t8",
  "num": "3.8",
  "title": "fail2ban на HQ-SRV: защита SSH от перебора",
  "nodes": ["HQ-SRV"],
  "desc": "Порт SSH ({{SSH_PORT}}), 3 неудачные авторизации, бан на 1 минуту, обязательная установка rsyslog.",
  "blocks": [
   {"title": "Пакеты (включая rsyslog) и настройка логирования sshd", "node": "HQ-SRV", "code": "apt-get install -y fail2ban iptables rsyslog\nsystemctl enable --now rsyslog\ncp -a /etc/openssh/sshd_config /etc/openssh/sshd_config.bak\nsed -i -E 's/^[#[:space:]]*SyslogFacility[[:space:]]+.*/SyslogFacility AUTHPRIV/' /etc/openssh/sshd_config\nsed -i -E 's/^[#[:space:]]*LogLevel[[:space:]]+.*/LogLevel INFO/' /etc/openssh/sshd_config\ngrep -q '^SyslogFacility ' /etc/openssh/sshd_config || echo 'SyslogFacility AUTHPRIV' >> /etc/openssh/sshd_config\ngrep -q '^LogLevel ' /etc/openssh/sshd_config || echo 'LogLevel INFO' >> /etc/openssh/sshd_config\nmkdir -p /etc/rsyslog.d && echo 'authpriv.* /var/log/auth.log' > /etc/rsyslog.d/10-authpriv.conf"},
   {"title": "Jail для порта {{SSH_PORT}} и запуск", "node": "HQ-SRV", "code": "mkdir -p /etc/fail2ban/jail.d\ncat > /etc/fail2ban/jail.d/sshd.local <<'EOF'\n[sshd]\nenabled = true\nport = {{SSH_PORT}}\nlogpath = /var/log/auth.log\nbackend = %(sshd_backend)s\nmaxretry = 3\nbantime = 1m\nEOF\nsystemctl restart rsyslog && sshd -t && systemctl restart sshd\nsystemctl enable --now fail2ban\nfail2ban-client status sshd", "danger": true}
  ],
  "checks": [
   {"node": "HQ-SRV", "note": "jail sshd активен", "code": "fail2ban-client status sshd"}
  ]
 },
 {
  "id": "m3t9",
  "num": "3.9",
  "title": "Резервное копирование директории HQ-SRV (Кибер Бэкап 18.5)",
  "nodes": ["HQ-SRV", "HQ-CLI"],
  "desc": "Заголовки ядра 6.12, установщик /mnt/CyberBackup_18.5_64-bit.x86_64, активация пробного периода и копирование /etc/ в локальную папку /backup/.",
  "blocks": [
   {"title": "Подготовка заголовков ядра и запуск установщика", "node": "HQ-SRV", "code": "uname -r\napt-get update && apt-get install -y kernel-headers-modules-6.12 kernel-source-6.12 gcc make dkms\nmkdir -p /backup\nmount /dev/sr0 /mnt 2>/dev/null || true\nbash /mnt/CyberBackup_18.5_64-bit.x86_64"},
   {"title": "Активация триала и создание плана в веб-консоли", "node": "HQ-CLI", "code": "# 1. Открыть http://{{HQ_SRV.ip}}:9877 и войти под root HQ-SRV\n# 2. Настройки -> Лицензии -> Запустить пробный период\n# 3. Устройства -> hq-srv.{{DOMAIN}} -> Защита -> Добавить план:\n#    - Данные: Файлы/папки -> /etc/\n#    - Место сохранения: Локальная папка -> /backup/\n# 4. Нажать Применить / Создать и Запустить сейчас", "manual": true}
  ],
  "checks": [
   {"node": "HQ-SRV", "note": "веб-консоль слушает 9877", "code": "ss -tlnp | grep 9877"},
   {"node": "HQ-SRV", "note": "архив .tibx создан в /backup", "code": "ls -lh /backup/"}
  ]
 },
 {
  "id": "m3t0",
  "num": "3.0",
  "title": "Итоговая проверка задания 3",
  "nodes": ["HQ-CLI", "HQ-SRV", "BR-SRV"],
  "desc": "Финальный прогон всех служб модулей 2 и 3.",
  "blocks": [
   {"title": "Сквозные проверки на клиенте", "node": "HQ-CLI", "code": "id noah.house\necho | openssl s_client -connect {{ISP_HQ.ip}}:443 -servername web.{{DOMAIN}} -cipher GOST2012-KUZNYECHIK-KUZNYECHIKOMAC 2>&1 | grep -E 'Protocol|Cipher|Verify return code'\nlpstat -p -d", "manual": true},
   {"title": "Состояние служб на HQ-SRV", "node": "HQ-SRV", "code": "systemctl status atop fail2ban cups mysqld httpd2 --no-pager | grep Active\nps aux | grep '[a]top'\nfail2ban-client status sshd\nls -lh /backup/"},
   {"title": "Проверка на BR-SRV", "node": "BR-SRV", "code": "head /etc/ansible/PC-INFO/*.yml\ndocker compose -f /opt/docker/compose.yaml ps\nsamba-tool user list | tail -10"}
  ],
  "checks": [
   {"node": "HQ-CLI", "note": "принтер по умолчанию HQ-PDF", "code": "lpstat -p -d"},
   {"node": "HQ-SRV", "note": "fail2ban активен на порту {{SSH_PORT}}", "code": "fail2ban-client status sshd"}
  ]
 }
];
