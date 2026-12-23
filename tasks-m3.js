window.TASKS_M3 = [
 {
  "id": "m3t1",
  "num": "3.1",
  "title": "Импорт пользователей в Samba AD из CSV (import.sh)",
  "nodes": [
   "BR-SRV",
   "HQ-CLI"
  ],
  "desc": "Копирование import.sh и users.csv с ISO, очистка Windows-переносов строк (CRLF) и запуск импорта.",
  "blocks": [
   {
    "title": "Копирование с ISO, очистка CRLF и импорт в домен",
    "node": "BR-SRV",
    "code": "mount /dev/sr0 /mnt 2>/dev/null || true\ncp -f /mnt/import.sh /mnt/users.csv /root/\nsed -i 's/\\r$//' /root/users.csv /root/import.sh\nbash /root/import.sh /root/users.csv\nsamba-tool user list | tail -15"
   },
   {
    "title": "Проверка доменного входа на клиенте HQ-CLI",
    "node": "HQ-CLI",
    "code": "echo '{{PASS}}' | kinit Administrator@{{REALM}}\nid noah.house && su - noah.house -c 'id'"
   }
  ],
  "checks": [
   {
    "node": "BR-SRV",
    "note": "Атрибуты импортированного пользователя",
    "code": "samba-tool user show noah.house | head -15"
   },
   {
    "node": "HQ-CLI",
    "note": "SSSD видит пользователя",
    "code": "getent passwd noah.house"
   }
  ]
 },
 {
  "id": "m3t2",
  "num": "3.2",
  "title": "Обратный прокси Nginx на ISP + DNS-записи A",
  "nodes": [
   "ISP",
   "BR-SRV"
  ],
  "desc": "Проксирование web.{{DOMAIN}} -> HQ-SRV:8080 и docker.{{DOMAIN}} -> BR-SRV:8080, регистрация A-записей в AD DNS.",
  "blocks": [
   {
    "title": "Настройка виртуальных хостов Nginx на ISP",
    "node": "ISP",
    "code": "mkdir -p /etc/nginx/sites-available.d /etc/nginx/sites-enabled.d\ncat > /etc/nginx/sites-available.d/default.conf <<'EOF'\nserver {\n    listen 80;\n    server_name web.{{DOMAIN}};\n    location / {\n        proxy_pass http://{{HQ_RTR_WAN.ip}}:8080;\n        proxy_set_header Host $host;\n        proxy_set_header X-Real-IP $remote_addr;\n    }\n}\nserver {\n    listen 80;\n    server_name docker.{{DOMAIN}};\n    location / {\n        proxy_pass http://{{BR_RTR_WAN.ip}}:8080;\n        proxy_set_header Host $host;\n        proxy_set_header X-Real-IP $remote_addr;\n    }\n}\nEOF\nln -sf /etc/nginx/sites-available.d/default.conf /etc/nginx/sites-enabled.d/default.conf\nnginx -t && systemctl enable --now nginx && systemctl restart nginx"
   },
   {
    "title": "Добавление A-записей web и docker в DNS на BR-SRV",
    "node": "BR-SRV",
    "code": "samba-tool dns add 127.0.0.1 {{DOMAIN}} web A {{ISP_HQ.ip}} -U Administrator%'{{PASS}}' 2>/dev/null || true\nsamba-tool dns add 127.0.0.1 {{DOMAIN}} docker A {{ISP_HQ.ip}} -U Administrator%'{{PASS}}' 2>/dev/null || true"
   }
  ],
  "checks": [
   {
    "node": "HQ-CLI",
    "note": "Проверка ответа обоих сайтов по доменным именам",
    "code": "curl -sI http://web.{{DOMAIN}}/ | head -1 && curl -sI http://docker.{{DOMAIN}}/ | head -1"
   }
  ]
 },
 {
  "id": "m3t3",
  "num": "3.3",
  "title": "Basic-аутентификация Nginx для web.{{DOMAIN}} (логин WEB)",
  "nodes": [
   "ISP"
  ],
  "desc": "Создание /etc/nginx/.htpasswd (права 644) для пользователя WEB с паролем {{PASS}} и включение auth_basic.",
  "blocks": [
   {
    "title": "Создание .htpasswd и включение auth_basic в Nginx",
    "node": "ISP",
    "code": "htpasswd -bc /etc/nginx/.htpasswd WEB '{{PASS}}'\nchmod 644 /etc/nginx/.htpasswd\nsed -i '/server_name.*web\\.{{DOMAIN}}/,/location \\// s|location / {|location / {\\n        auth_basic \"Authorized access\";\\n        auth_basic_user_file /etc/nginx/.htpasswd;|' /etc/nginx/sites-available.d/default.conf\nnginx -t && systemctl restart nginx"
   }
  ],
  "checks": [
   {
    "node": "HQ-CLI",
    "note": "401 без пароля и 200 с паролем",
    "code": "curl -sI http://web.{{DOMAIN}}/ | head -1 && curl -s -u WEB:'{{PASS}}' -o /dev/null -w '%{http_code}\\n' http://web.{{DOMAIN}}/"
   }
  ]
 },
 {
  "id": "m3t4",
  "num": "3.4",
  "title": "Центр сертификации ГОСТ на HQ-SRV, HTTPS на ISP и доверие на HQ-CLI",
  "nodes": [
   "HQ-SRV",
   "ISP",
   "HQ-CLI"
  ],
  "desc": "Выпуск корневого и конечных ГОСТ-сертификатов (30 дней), перенос на ISP, включение ГОСТ TLS + редиректа 80->443 и установка доверия на HQ-CLI.",
  "blocks": [
   {
    "title": "Выпуск корневого ЦС и сертификатов web/docker на 30 дней",
    "node": "HQ-SRV",
    "code": "control openssl-gost enabled\nmkdir -p /etc/pki/gost && cd /etc/pki/gost\nopenssl genpkey -algorithm gost2012_256 -pkeyopt paramset:TCB -out ca.key\nopenssl req -new -x509 -md_gost12_256 -days 90 -key ca.key -out ca.crt -subj '/C=RU/CN=au-team Root CA'\nfor host in web.{{DOMAIN}} docker.{{DOMAIN}}; do\n  openssl genpkey -algorithm gost2012_256 -pkeyopt paramset:A -out ${host}.key\n  openssl req -new -md_gost12_256 -key ${host}.key -out ${host}.csr -subj \"/C=RU/CN=${host}\"\n  openssl x509 -req -in ${host}.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out ${host}.crt -days 30\ndone\nls -l /etc/pki/gost/"
   },
   {
    "title": "Копирование сертификатов с HQ-SRV на ISP (по sshpass)",
    "node": "HQ-SRV",
    "code": "sshpass -p '{{PASS}}' scp -o StrictHostKeyChecking=no /etc/pki/gost/*.key /etc/pki/gost/*.crt root@{{ISP_HQ.ip}}:/etc/nginx/"
   },
   {
    "title": "Настройка ГОСТ HTTPS и редиректа 80 -> 443 на ISP",
    "node": "ISP",
    "code": "control openssl-gost enabled\ncat > /etc/nginx/sites-available.d/default.conf <<'EOF'\nserver {\n    listen 80;\n    server_name web.{{DOMAIN}} docker.{{DOMAIN}};\n    return 301 https://$host$request_uri;\n}\nserver {\n    listen 443 ssl;\n    server_name web.{{DOMAIN}};\n    ssl_certificate /etc/nginx/web.{{DOMAIN}}.crt;\n    ssl_certificate_key /etc/nginx/web.{{DOMAIN}}.key;\n    ssl_ciphers GOST2012-KUZNYECHIK-KUZNYECHIKOMAC;\n    ssl_protocols TLSv1.2;\n    ssl_prefer_server_ciphers on;\n    location / {\n        proxy_pass http://{{HQ_RTR_WAN.ip}}:8080;\n        proxy_set_header Host $host;\n        auth_basic \"Authorized access\";\n        auth_basic_user_file /etc/nginx/.htpasswd;\n    }\n}\nserver {\n    listen 443 ssl;\n    server_name docker.{{DOMAIN}};\n    ssl_certificate /etc/nginx/docker.{{DOMAIN}}.crt;\n    ssl_certificate_key /etc/nginx/docker.{{DOMAIN}}.key;\n    ssl_ciphers GOST2012-KUZNYECHIK-KUZNYECHIKOMAC;\n    ssl_protocols TLSv1.2;\n    ssl_prefer_server_ciphers on;\n    location / {\n        proxy_pass http://{{BR_RTR_WAN.ip}}:8080;\n        proxy_set_header Host $host;\n    }\n}\nEOF\nnginx -t && systemctl restart nginx"
   },
   {
    "title": "Установка доверия к ca.crt и КриптоПро CSP 5 на HQ-CLI",
    "node": "HQ-CLI",
    "code": "control openssl-gost enabled\nsshpass -p '{{PASS}}' scp -o StrictHostKeyChecking=no root@{{ISP_HQ.ip}}:/etc/nginx/ca.crt /etc/pki/ca-trust/source/anchors/\nupdate-ca-trust\nsshpass -p '{{PASS}}' scp -o StrictHostKeyChecking=no -P {{SSH_PORT}} sshuser@{{HQ_SRV.ip}}:/mnt/Cryptopro-linux-amd64.tgz /tmp/\ntar xzf /tmp/Cryptopro-linux-amd64.tgz -C /tmp/\nbash /tmp/linux-amd64*/install_gui.sh\n/opt/cprocsp/bin/amd64/certmgr -install -store mRoot -file /etc/pki/ca-trust/source/anchors/ca.crt\nsu - user -c '/opt/cprocsp/bin/amd64/certmgr -install -store uRoot -file /etc/pki/ca-trust/source/anchors/ca.crt'"
   },
   {
    "title": "Включить ГОСТ в Яндекс Браузере",
    "node": "HQ-CLI",
    "code": "# В Яндекс Браузере: Настройки -> Системные\n# Включить: Подключаться к сайтам, использующим шифрование по ГОСТ\n# Перезапустить браузер и проверить https://web.{{DOMAIN}} и https://docker.{{DOMAIN}}",
    "manual": true
   }
  ],
  "checks": [
   {
    "node": "HQ-CLI",
    "note": "Verify return code: 0 (ok) и шифр GOST2012",
    "code": "echo | openssl s_client -connect {{ISP_HQ.ip}}:443 -servername web.{{DOMAIN}} -cipher GOST2012-KUZNYECHIK-KUZNYECHIKOMAC 2>&1 | grep -E 'Protocol|Cipher|Verify return code'"
   }
  ]
 },
 {
  "id": "m3t5",
  "num": "3.5",
  "title": "Мониторинг atop на HQ-SRV (интервал 420 сек)",
  "nodes": [
   "HQ-SRV"
  ],
  "desc": "Настройка /etc/default/atop с LOGINTERVAL=420 и LOGOPTS='-a'.",
  "blocks": [
   {
    "title": "Настройка /etc/default/atop и перезапуск службы",
    "node": "HQ-SRV",
    "code": "printf \"LOGOPTS='-a'\\nLOGINTERVAL=420\\nLOGGENERATIONS=28\\nLOGPATH=/var/log/atop\\n\" > /etc/default/atop\nsystemctl enable --now atop && systemctl restart atop\nps aux | grep '[a]top'"
   }
  ],
  "checks": [
   {
    "node": "HQ-SRV",
    "note": "В аргументах процесса видны -a и 420",
    "code": "ps aux | grep '[a]top'"
   }
  ]
 },
 {
  "id": "m3t6",
  "num": "3.6",
  "title": "Принт-сервер CUPS и виртуальный PDF-принтер (HQ-PDF)",
  "nodes": [
   "HQ-SRV",
   "HQ-CLI"
  ],
  "desc": "Открытие CUPS на 0.0.0.0:631 на HQ-SRV и подключение принтера HQ-PDF по умолчанию на HQ-CLI.",
  "blocks": [
   {
    "title": "Публикация Cups-PDF по сети на HQ-SRV",
    "node": "HQ-SRV",
    "code": "sed -i 's/Listen localhost:631/Listen 0.0.0.0:631/' /etc/cups/cupsd.conf\nsystemctl enable --now cups && systemctl restart cups\ncupsctl --remote-any --share-printers\nlpadmin -p Cups-PDF -E -o printer-is-shared=true\nlpstat -p -d"
   },
   {
    "title": "Подключение HQ-PDF по умолчанию и тестовая печать на HQ-CLI",
    "node": "HQ-CLI",
    "code": "systemctl enable --now cups\nlpadmin -x Cups-PDF 2>/dev/null || true\nlpadmin -p HQ-PDF -v ipp://hq-srv.{{DOMAIN}}:631/printers/Cups-PDF -m everywhere -E\nlpadmin -d HQ-PDF\necho 'Test print from hq-cli' | lp -d HQ-PDF"
   }
  ],
  "checks": [
   {
    "node": "HQ-CLI",
    "note": "Принтер по умолчанию HQ-PDF",
    "code": "lpstat -p -d"
   },
   {
    "node": "HQ-SRV",
    "note": "Сформированный PDF-файл в спуле",
    "code": "ls -lh /var/spool/cups-pdf/ANONYMOUS/"
   }
  ]
 },
 {
  "id": "m3t7",
  "num": "3.7",
  "title": "Ansible Playbook get_hostname_address.yml на BR-SRV",
  "nodes": [
   "BR-SRV"
  ],
  "desc": "Сбор имени хоста и IPv4-адреса HQ-SRV и HQ-CLI в /etc/ansible/PC-INFO/.",
  "blocks": [
   {
    "title": "Создание плейбука и запуск сбора данных",
    "node": "BR-SRV",
    "code": "mkdir -p /etc/ansible/PC-INFO\ncat > /etc/ansible/get_hostname_address.yml <<'EOF'\n- name: Get_hostname\n  hosts: hq-srv.{{DOMAIN}},hq-cli.{{DOMAIN}}\n  tasks:\n    - name: Save hostname ip\n      copy:\n        dest: /etc/ansible/PC-INFO/{{ ansible_hostname }}.yml\n        content: |\n          Hostname: {{ ansible_hostname }}\n          IP_Address: {{ ansible_default_ipv4.address }}\n      delegate_to: localhost\nEOF\ncd /etc/ansible && ansible-playbook get_hostname_address.yml\nhead /etc/ansible/PC-INFO/*.yml"
   }
  ],
  "checks": [
   {
    "node": "BR-SRV",
    "note": "Файлы hq-srv.yml и hq-cli.yml созданы",
    "code": "ls -l /etc/ansible/PC-INFO/"
   }
  ]
 },
 {
  "id": "m3t8",
  "num": "3.8",
  "title": "Fail2ban на HQ-SRV: защита SSH (порт {{SSH_PORT}})",
  "nodes": [
   "HQ-SRV"
  ],
  "desc": "Настройка AUTHPRIV в /var/log/auth.log и jail для sshd (3 попытки, бан 1 минута).",
  "blocks": [
   {
    "title": "Логирование sshd + создание jail sshd и запуск fail2ban",
    "node": "HQ-SRV",
    "code": "systemctl enable --now rsyslog\ncp -an /etc/openssh/sshd_config /etc/openssh/sshd_config.bak\nsed -i -E 's/^[#[:space:]]*SyslogFacility[[:space:]]+.*/SyslogFacility AUTHPRIV/; s/^[#[:space:]]*LogLevel[[:space:]]+.*/LogLevel INFO/' /etc/openssh/sshd_config\ngrep -q '^SyslogFacility ' /etc/openssh/sshd_config || echo 'SyslogFacility AUTHPRIV' >> /etc/openssh/sshd_config\ngrep -q '^LogLevel ' /etc/openssh/sshd_config || echo 'LogLevel INFO' >> /etc/openssh/sshd_config\nmkdir -p /etc/rsyslog.d /etc/fail2ban/jail.d\necho 'authpriv.* /var/log/auth.log' > /etc/rsyslog.d/10-authpriv.conf\ncat > /etc/fail2ban/jail.d/sshd.local <<'EOF'\n[sshd]\nenabled = true\nport = {{SSH_PORT}}\nlogpath = /var/log/auth.log\nbackend = %(sshd_backend)s\nmaxretry = 3\nbantime = 1m\nEOF\nsystemctl restart rsyslog && sshd -t && systemctl restart sshd\nsystemctl enable --now fail2ban && fail2ban-client status sshd",
    "danger": true
   }
  ],
  "checks": [
   {
    "node": "HQ-SRV",
    "note": "Изолятор sshd активен",
    "code": "fail2ban-client status sshd"
   }
  ]
 },
 {
  "id": "m3t9",
  "num": "3.9",
  "title": "Резервное копирование Кибер Бэкап 18.5 на HQ-SRV",
  "nodes": [
   "HQ-SRV",
   "HQ-CLI"
  ],
  "desc": "Создание /backup, запуск установщика с ISO и настройка плана копирования /etc/ через веб-консоль.",
  "blocks": [
   {
    "title": "Запуск установщика Кибер Бэкап 18.5 на HQ-SRV",
    "node": "HQ-SRV",
    "code": "mkdir -p /backup\nmount /dev/sr0 /mnt 2>/dev/null || true\nbash /mnt/CyberBackup_18.5_64-bit.x86_64"
   },
   {
    "title": "Настройка плана в веб-консоли (http://{{HQ_SRV.ip}}:9877)",
    "node": "HQ-CLI",
    "code": "# 1. Открыть http://{{HQ_SRV.ip}}:9877 (логин root, пароль {{PASS}})\n# 2. Настройки -> Лицензии -> Запустить пробный период\n# 3. Устройства -> hq-srv.{{DOMAIN}} -> Защита -> Добавить план:\n#    - Что копировать: Файлы/папки -> /etc/\n#    - Куда сохранять: Локальная папка -> /backup/\n# 4. Применить -> Запустить сейчас",
    "manual": true
   }
  ],
  "checks": [
   {
    "node": "HQ-SRV",
    "note": "Порт 9877 слушается и .tibx создан",
    "code": "ss -tlnp | grep 9877 && ls -lh /backup/"
   }
  ]
 },
 {
  "id": "m3t10",
  "num": "3.10",
  "title": "Защита GRE-туннеля IPsec (HQ-RTR <-> BR-RTR, ALT Linux strongSwan)",
  "nodes": [
   "HQ-RTR",
   "BR-RTR"
  ],
  "desc": "Настройка шифрования GRE-туннеля ({{GRE_HQ.ip}} <-> {{GRE_BR.ip}}) в транспортном режиме через strongSwan (IKEv2 / PSK).",
  "blocks": [
   {
    "title": "Настройка strongSwan на HQ-RTR ({{HQ_RTR_WAN.ip}} <-> {{BR_RTR_WAN.ip}})",
    "node": "HQ-RTR",
    "code": "cat > /etc/strongswan/ipsec.conf <<'EOF'\nconfig setup\n    charondebug=\"ike 1, knl 1, cfg 0\"\n\nconn gre-ipsec\n    auto=start\n    type=transport\n    authby=secret\n    left={{HQ_RTR_WAN.ip}}\n    leftprotoport=47\n    right={{BR_RTR_WAN.ip}}\n    rightprotoport=47\n    ike=aes256-sha256-modp2048!\n    esp=aes256-sha256!\nEOF\necho '{{HQ_RTR_WAN.ip}} {{BR_RTR_WAN.ip}} : PSK \"{{PASS}}\"' > /etc/strongswan/ipsec.secrets\nchmod 600 /etc/strongswan/ipsec.secrets\nsystemctl enable --now strongswan && systemctl restart strongswan"
   },
   {
    "title": "Зеркальная настройка strongSwan на BR-RTR ({{BR_RTR_WAN.ip}} <-> {{HQ_RTR_WAN.ip}})",
    "node": "BR-RTR",
    "code": "cat > /etc/strongswan/ipsec.conf <<'EOF'\nconfig setup\n    charondebug=\"ike 1, knl 1, cfg 0\"\n\nconn gre-ipsec\n    auto=start\n    type=transport\n    authby=secret\n    left={{BR_RTR_WAN.ip}}\n    leftprotoport=47\n    right={{HQ_RTR_WAN.ip}}\n    rightprotoport=47\n    ike=aes256-sha256-modp2048!\n    esp=aes256-sha256!\nEOF\necho '{{BR_RTR_WAN.ip}} {{HQ_RTR_WAN.ip}} : PSK \"{{PASS}}\"' > /etc/strongswan/ipsec.secrets\nchmod 600 /etc/strongswan/ipsec.secrets\nsystemctl enable --now strongswan && systemctl restart strongswan"
   }
  ],
  "checks": [
   {
    "node": "HQ-RTR",
    "note": "Туннель gre-ipsec в статусе ESTABLISHED и ping через GRE работает",
    "code": "ipsec statusall && ping -c 3 {{GRE_BR.ip}}"
   }
  ]
 },
 {
  "id": "m3t0",
  "num": "3.0",
  "title": "Финальная сквозная проверка всего экзамена",
  "nodes": [
   "HQ-CLI",
   "HQ-SRV",
   "BR-SRV"
  ],
  "desc": "Единый проверочный прогон всех критериев модулей 2 и 3 перед сдачей.",
  "blocks": [
   {
    "title": "Сквозная проверка с клиента HQ-CLI",
    "node": "HQ-CLI",
    "code": "id hquser1 && id noah.house\nsu - hquser1 -c 'sudo -n id'\nlpstat -p -d\necho | openssl s_client -connect {{ISP_HQ.ip}}:443 -servername web.{{DOMAIN}} -cipher GOST2012-KUZNYECHIK-KUZNYECHIKOMAC 2>&1 | grep -E 'Protocol|Cipher|Verify return code'"
   },
   {
    "title": "Сквозная проверка служб на HQ-SRV",
    "node": "HQ-SRV",
    "code": "df -h /raid && exportfs -v\nsystemctl is-active atop fail2ban cups mysqld httpd2\nps aux | grep '[a]top'\nfail2ban-client status sshd\nls -lh /backup/ /var/spool/cups-pdf/ANONYMOUS/"
   },
   {
    "title": "Сквозная проверка служб на BR-SRV",
    "node": "BR-SRV",
    "code": "samba-tool domain info 127.0.0.1\nansible all -m ping && head /etc/ansible/PC-INFO/*.yml\ndocker compose -f /opt/docker/compose.yaml ps"
   }
  ],
  "checks": []
 }
];
