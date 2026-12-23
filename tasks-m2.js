window.TASKS_M2 = [
 {
  "id": "m2t0",
  "num": "2.0",
  "title": "Что на стенде задания 2 уже преднастроено",
  "nodes": ["ISP", "HQ-RTR", "BR-RTR", "BR-FW", "HQ-SRV", "BR-SRV", "HQ-CLI"],
  "desc": "Задание 2 выполняется на ОТДЕЛЬНОМ стенде. Сначала samba-tool domain info: отвечает — только настраиваешь, молчит — разворачиваешь по варианту Б в пункте 2.1.",
  "blocks": [
   {"title": "Живой ли домен", "node": "BR-SRV", "code": "samba-tool domain info 127.0.0.1\nsystemctl status samba --no-pager | head -6\nsamba-tool user list"},
   {"title": "Два доп. диска по 1 ГБ", "node": "HQ-SRV", "code": "lsblk\nfdisk -l 2>/dev/null | grep -E '^Disk /dev'"},
   {"title": "Сеть, туннель, маршрутизация", "node": "любой узел", "code": "ip -c -br a\nip route\nping -c2 {{BR_SRV.ip}}"},
   {"title": "DHCP и DNS", "node": "HQ-CLI", "code": "ip -c -br a\ncat /etc/resolv.conf\nhost hq-srv.{{DOMAIN}}"},
   {"title": "Учётки и SSH", "node": "HQ-SRV", "code": "id sshuser\nss -tlnp | grep {{SSH_PORT}}"}
  ],
  "checks": []
 },
 {
  "id": "m2t1",
  "num": "2.1",
  "title": "Контроллер домена Samba DC: пользователи, политика, ввод HQ-CLI в домен",
  "nodes": ["BR-SRV", "HQ-CLI"],
  "desc": "Домен au-team.irpo на BR-SRV. На HQ-CLI: короткие имена в sssd (use_fully_qualified_names = False), pam_mkhomedir.so и control sudo public.",
  "blocks": [
   {"title": "Вариант Б, если DC нет: снять конфликты и очистить базы", "node": "BR-SRV", "code": "apt-get update && apt-get install -y task-samba-dc &&\nfor service in smb nmb krb5kdc slapd bind; do\n  systemctl disable $service 2>/dev/null; systemctl stop $service 2>/dev/null\ndone &&\nrm -f /etc/samba/smb.conf &&\nrm -rf /var/lib/samba &&\nrm -rf /var/cache/samba &&\nmkdir -p /var/lib/samba/sysvol", "danger": true},
   {"title": "Вариант Б: интерактивное развёртывание домена", "node": "BR-SRV", "code": "samba-tool domain provision\n# Administrator password: {{PASS}}", "manual": true},
   {"title": "Вариант Б: krb5, автозапуск и DNS на себя", "node": "BR-SRV", "code": "cp /var/lib/samba/private/krb5.conf /etc/krb5.conf\nsed -i 's/^nameserver.*/nameserver 127.0.0.1/' /etc/resolv.conf\nsystemctl enable --now samba\nkinit administrator@{{REALM}}\nklist", "manual": true},
   {"title": "Политика паролей: длина 8, блокировка после 5 неудач", "node": "BR-SRV", "code": "samba-tool domain passwordsettings set --min-pwd-length=8\nsamba-tool domain passwordsettings set --lockout-threshold=5\nsamba-tool domain passwordsettings set --account-lockout-duration=30"},
   {"title": "Пользователи hquser1..5 и группа hq", "node": "BR-SRV", "code": "for i in 1 2 3 4 5; do\n  samba-tool user create hquser$i {{PASS}} --given-name='HQ User '$i --surname='User'$i\ndone\nsamba-tool group add hq\nfor i in 1 2 3 4 5; do samba-tool group addmembers hq hquser$i; done\nsamba-tool group listmembers hq"},
   {"title": "DNS на контроллер и проверка SRV-записей", "node": "HQ-CLI", "code": "sed -i 's/^nameserver.*/nameserver {{BR_SRV.ip}}/' /etc/resolv.conf\nhost -t SRV _ldap._tcp.{{DOMAIN}} {{BR_SRV.ip}}"},
   {"title": "Ввод в домен, короткие имена и mkhomedir", "node": "HQ-CLI", "code": "apt-get install -y sssd sssd-ad adcli realmd samba-common-tools bind-utils pam_mkhomedir\nrealm join --user=Administrator {{DOMAIN}}\nsed -i 's/use_fully_qualified_names = True/use_fully_qualified_names = False/' /etc/sssd/sssd.conf\ngrep -q 'pam_mkhomedir.so' /etc/pam.d/system-auth || echo 'session optional pam_mkhomedir.so skel=/etc/skel umask=0077' >> /etc/pam.d/system-auth\nsystemctl enable --now sssd && systemctl restart sssd\nid hquser1"},
   {"title": "sudo только на cat, grep, id и открытие control sudo", "node": "HQ-CLI", "code": "control sudo public\ncat > /etc/sudoers.d/hq <<'EOF'\n%hq ALL=(ALL) NOPASSWD:/usr/bin/cat,/usr/bin/grep,/usr/bin/id\nEOF\nchmod 440 /etc/sudoers.d/hq\nvisudo -cf /etc/sudoers.d/hq"}
  ],
  "checks": [
   {"node": "BR-SRV", "note": "Domain: {{DOMAIN}}", "code": "samba-tool domain info 127.0.0.1"},
   {"node": "HQ-CLI", "note": "uid и группы, включая hq", "code": "id hquser1"},
   {"node": "HQ-CLI", "note": "id выполнилась без пароля", "code": "su - hquser1 -c 'sudo -n id'"}
  ]
 },
 {
  "id": "m2t2",
  "num": "2.2",
  "title": "Файловое хранилище: RAID0 на md0 из двух дисков по 1 ГБ",
  "nodes": ["HQ-SRV"],
  "desc": "RAID0 на /dev/md0 с сохранением в /etc/mdadm.conf и монтированием в /raid.",
  "blocks": [
   {"title": "Посмотреть диски", "node": "HQ-SRV", "code": "lsblk\nblkid"},
   {"title": "Собрать массив и сохранить в mdadm.conf", "node": "HQ-SRV", "code": "apt-get install -y mdadm\nmdadm --create --verbose --run /dev/md0 -l 0 -n 2 /dev/sdb /dev/sdc\necho 'DEVICE partitions' > /etc/mdadm.conf\nmdadm --detail --scan --verbose | tee -a /etc/mdadm.conf"},
   {"title": "Файловая система и автомонтирование", "node": "HQ-SRV", "code": "mkfs.ext4 -F /dev/md0\nmkdir -p /raid\necho '/dev/md0 /raid ext4 defaults 0 0' >> /etc/fstab\nmount -av && df -h /raid"}
  ],
  "checks": [
   {"node": "HQ-SRV", "note": "md0 : active raid0", "code": "cat /proc/mdstat"},
   {"node": "HQ-SRV", "note": "смонтировано в /raid", "code": "df -h /raid"}
  ]
 },
 {
  "id": "m2t3",
  "num": "2.3",
  "title": "NFS на HQ-SRV и монтирование на HQ-CLI",
  "nodes": ["HQ-SRV", "HQ-CLI"],
  "desc": "Общий ресурс /raid/nfs с rw исключительно для сети HQ-CLI и автомонтирование через /etc/fstab с опцией _netdev.",
  "blocks": [
   {"title": "Пакеты и ресурс на сервере", "node": "HQ-SRV", "code": "apt-get install -y nfs-server nfs-utils\nmkdir -p /raid/nfs\nchmod 777 /raid/nfs\ncat > /etc/exports <<'EOF'\n/raid/nfs  {{HQ_RTR_V200.net}}/{{HQ_RTR_V200.pfx}}(rw,sync,no_subtree_check,no_root_squash)\nEOF\nexportfs -arv\nsystemctl enable --now nfs-server\nshowmount -e localhost"},
   {"title": "Монтирование на клиенте через /etc/fstab с _netdev", "node": "HQ-CLI", "code": "apt-get install -y nfs-utils nfs-clients\nmkdir -p /mnt/nfs\nchmod -R 777 /mnt/nfs\necho '{{HQ_SRV.ip}}:/raid/nfs /mnt/nfs nfs defaults,_netdev 0 0' >> /etc/fstab\nmount -av && df -h | grep nfs"}
  ],
  "checks": [
   {"node": "HQ-SRV", "note": "проверка экспорта", "code": "exportfs -v"},
   {"node": "HQ-CLI", "note": "создание тестового файла", "code": "touch /mnt/nfs/proba && ls -l /mnt/nfs"}
  ]
 },
 {
  "id": "m2t4",
  "num": "2.4",
  "title": "Служба времени chrony: ISP сервером, четыре клиента",
  "nodes": ["ISP", "HQ-SRV", "HQ-CLI", "BR-RTR", "BR-SRV"],
  "desc": "Сервер времени — ISP (local stratum 5), клиенты: HQ-SRV, HQ-CLI, BR-RTR, BR-SRV. В ALT Linux сохранение правил через iptables-save > /etc/sysconfig/iptables.",
  "blocks": [
   {"title": "Конфиг сервера и сохранение iptables", "node": "ISP", "code": "apt-get install -y chrony\ncat > /etc/chrony.conf <<'EOF'\npool {{NTP_POOL}} iburst\nlocal stratum 5\nallow all\nEOF\nsystemctl enable --now chronyd && systemctl restart chronyd\niptables -C INPUT -p udp --dport 123 -j ACCEPT 2>/dev/null || iptables -A INPUT -p udp --dport 123 -j ACCEPT\niptables-save > /etc/sysconfig/iptables\nsystemctl enable --now iptables"},
   {"title": "Клиент HQ-SRV", "node": "HQ-SRV", "code": "apt-get install -y chrony\nsed -i 's/^pool /#pool /g' /etc/chrony.conf\necho 'server {{ISP_HQ.ip}} iburst' >> /etc/chrony.conf\nsystemctl enable --now chronyd && systemctl restart chronyd"},
   {"title": "Клиент HQ-CLI", "node": "HQ-CLI", "code": "apt-get install -y chrony\nsed -i 's/^pool /#pool /g' /etc/chrony.conf\necho 'server {{ISP_HQ.ip}} iburst' >> /etc/chrony.conf\nsystemctl enable --now chronyd && systemctl restart chronyd"},
   {"title": "Клиент BR-RTR", "node": "BR-RTR", "code": "apt-get install -y chrony\nsed -i 's/^pool /#pool /g' /etc/chrony.conf\necho 'server {{ISP_BR.ip}} iburst' >> /etc/chrony.conf\nsystemctl enable --now chronyd && systemctl restart chronyd"},
   {"title": "Клиент BR-SRV", "node": "BR-SRV", "code": "apt-get install -y chrony\nsed -i 's/^pool /#pool /g' /etc/chrony.conf\necho 'server {{ISP_BR.ip}} iburst' >> /etc/chrony.conf\nsystemctl enable --now chronyd && systemctl restart chronyd"}
  ],
  "checks": [
   {"node": "ISP", "note": "Stratum: 5", "code": "chronyc tracking"},
   {"node": "HQ-SRV", "note": "у источника знак *", "code": "chronyc sources -v"},
   {"node": "BR-SRV", "note": "синхронизация из-за экрана", "code": "chronyc sources -v"}
  ]
 },
 {
  "id": "m2t5",
  "num": "2.5",
  "title": "Ansible на BR-SRV: инвентарь из четырёх машин и pong",
  "nodes": ["BR-SRV"],
  "desc": "Инвентарь: HQ-SRV, HQ-CLI (порт 22), HQ-RTR и BR-RTR. В ansible.cfg отключены host_key_checking и предупреждения Python.",
  "blocks": [
   {"title": "Пакеты и ansible.cfg", "node": "BR-SRV", "code": "apt-get update && apt-get install -y ansible sshpass\nmkdir -p /etc/ansible/PC-INFO\ncat > /etc/ansible/ansible.cfg <<'EOF'\n[defaults]\ninventory          = /etc/ansible/hosts\nhost_key_checking  = False\ninterpreter_python = auto_silent\nremote_user        = sshuser\nprivate_key_file   = /root/.ssh/id_rsa\nEOF"},
   {"title": "Инвентарь: четыре узла", "node": "BR-SRV", "code": "cat > /etc/ansible/hosts <<'EOF'\n[all]\nhq-srv.{{DOMAIN}}  ansible_host={{HQ_SRV.ip}}     ansible_user=sshuser   ansible_port={{SSH_PORT}}\nhq-cli.{{DOMAIN}}  ansible_host={{HQ_CLI.ip}}     ansible_user=sshuser   ansible_port=22\nhq-rtr.{{DOMAIN}}  ansible_host={{HQ_RTR_WAN.ip}} ansible_user=net_admin ansible_port=22\nbr-rtr.{{DOMAIN}}  ansible_host={{BR_RTR_WAN.ip}} ansible_user=net_admin ansible_port=22\nEOF"},
   {"title": "Ключ и рассылка", "node": "BR-SRV", "code": "ssh-keygen -t rsa -b 4096 -N '' -f /root/.ssh/id_rsa\nssh-copy-id -o PubkeyAuthentication=no -p {{SSH_PORT}} sshuser@{{HQ_SRV.ip}}\nssh-copy-id -o PubkeyAuthentication=no -p 22 sshuser@{{HQ_CLI.ip}}\nssh-copy-id -o PubkeyAuthentication=no net_admin@{{HQ_RTR_WAN.ip}}\nssh-copy-id -o PubkeyAuthentication=no net_admin@{{BR_RTR_WAN.ip}}\nansible all -m ping"}
  ],
  "checks": [
   {"node": "BR-SRV", "note": "4 ответа pong", "code": "ansible all -m ping | grep -c pong"}
  ]
 },
 {
  "id": "m2t6",
  "num": "2.6",
  "title": "Веб-приложение testapp в Docker на BR-SRV",
  "nodes": ["BR-SRV"],
  "desc": "Стек из двух контейнеров: приложение (site:latest, проброс 8080:8000) и база (mariadb:10.11, том db_data). Сохранение записей после reboot.",
  "blocks": [
   {"title": "Пакеты и импорт образов с ISO", "node": "BR-SRV", "code": "apt-get install -y docker-engine docker-compose-v2\nsystemctl enable --now docker.service\nmount /dev/sr0 /mnt/ 2>/dev/null || true\ndocker load < /mnt/docker/site_latest.tar\ndocker load < /mnt/docker/mariadb_latest.tar\ndocker images"},
   {"title": "compose.yaml с точными переменными и томом db_data", "node": "BR-SRV", "code": "mkdir -p /opt/docker && cd /opt/docker\ncat > /opt/docker/compose.yaml <<'EOF'\nservices:\n  tespapp:\n    image: site:latest\n    container_name: tespapp\n    restart: always\n    ports:\n      - '8080:8000'\n    environment:\n      DB_TYPE: maria\n      DB_HOST: db\n      DB_PORT: '3306'\n      DB_NAME: appdb_maria\n      DB_USER: webapp\n      DB_PASS: {{PASS}}\n    depends_on:\n      - db\n  db:\n    image: mariadb:10.11\n    container_name: db\n    restart: always\n    volumes:\n      - db_data:/var/lib/mysql\n    environment:\n      MARIADB_ROOT_PASSWORD: {{PASS}}\n      MARIADB_DATABASE: appdb_maria\n      MARIADB_USER: webapp\n      MARIADB_PASSWORD: {{PASS}}\n\nvolumes:\n  db_data:\nEOF"},
   {"title": "Запуск стека и проверка", "node": "BR-SRV", "code": "cd /opt/docker && docker compose up -d\nsleep 12 && docker compose ps\ncurl -sI http://localhost:8080 | head -5"}
  ],
  "checks": [
   {"node": "BR-SRV", "note": "оба контейнера Up", "code": "docker compose ps"},
   {"node": "HQ-CLI", "note": "доступ с других узлов", "code": "curl -sI http://{{BR_SRV.ip}}:8080 | head -3"}
  ]
 },
 {
  "id": "m2t7",
  "num": "2.7",
  "title": "Веб-приложение на HQ-SRV: Apache + MariaDB + дамп db",
  "nodes": ["HQ-SRV"],
  "desc": "Пакет lamp-server, службы mariadb и httpd2. База db, пользователь user, пароль password.",
  "blocks": [
   {"title": "Установить стек и скопировать файлы", "node": "HQ-SRV", "code": "apt-get install -y lamp-server\nsystemctl enable --now mariadb httpd2\nmount /dev/sr0 /mnt/ 2>/dev/null || true\ncp /mnt/web/index.php /var/www/html/\ncp /mnt/web/logo.png /var/www/html/ 2>/dev/null || true\ncp -r /mnt/web/images /var/www/html/ 2>/dev/null || true"},
   {"title": "Создать базу db и импортировать дамп", "node": "HQ-SRV", "code": "mariadb -u root -e \"CREATE DATABASE IF NOT EXISTS db; CREATE USER IF NOT EXISTS 'user'@'localhost' IDENTIFIED BY 'password'; GRANT ALL PRIVILEGES ON db.* TO 'user'@'localhost'; FLUSH PRIVILEGES;\"\nmariadb -u root db < /mnt/web/dump.sql\nsystemctl restart mysqld httpd2"}
  ],
  "checks": [
   {"node": "HQ-SRV", "note": "страница приложения отвечает", "code": "curl -s http://localhost/ | head -15"},
   {"node": "HQ-SRV", "note": "таблицы в базе db", "code": "mariadb -u user -ppassword -D db -e 'SHOW TABLES;'"}
  ]
 },
 {
  "id": "m2t8",
  "num": "2.8",
  "title": "Статическая трансляция портов на HQ-RTR и BR-RTR",
  "nodes": ["HQ-RTR", "BR-RTR"],
  "desc": "Проброс портов 8080 и {{SSH_PORT}} через DNAT + FORWARD (с ESTABLISHED,RELATED) и сохранение в /etc/sysconfig/iptables.",
  "blocks": [
   {"title": "Проброс на HQ-RTR", "node": "HQ-RTR", "code": "iptables -t nat -A PREROUTING -i {{IF_HQRTR_WAN}} -p tcp --dport 8080 -j DNAT --to-destination {{HQ_SRV.ip}}:80\niptables -A FORWARD -d {{HQ_SRV.ip}} -p tcp --dport 80 -j ACCEPT\niptables -t nat -A PREROUTING -i {{IF_HQRTR_WAN}} -p tcp --dport {{SSH_PORT}} -j DNAT --to-destination {{HQ_SRV.ip}}:{{SSH_PORT}}\niptables -A FORWARD -d {{HQ_SRV.ip}} -p tcp --dport {{SSH_PORT}} -j ACCEPT\niptables -C FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null || iptables -I FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT\niptables-save > /etc/sysconfig/iptables\nsystemctl enable --now iptables"},
   {"title": "Проброс на BR-RTR", "node": "BR-RTR", "code": "iptables -t nat -A PREROUTING -i {{IF_BRRTR_WAN}} -p tcp --dport 8080 -j DNAT --to-destination {{BR_SRV.ip}}:8080\niptables -A FORWARD -d {{BR_SRV.ip}} -p tcp --dport 8080 -j ACCEPT\niptables -t nat -A PREROUTING -i {{IF_BRRTR_WAN}} -p tcp --dport {{SSH_PORT}} -j DNAT --to-destination {{BR_SRV.ip}}:{{SSH_PORT}}\niptables -A FORWARD -d {{BR_SRV.ip}} -p tcp --dport {{SSH_PORT}} -j ACCEPT\niptables -C FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null || iptables -I FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT\niptables-save > /etc/sysconfig/iptables\nsystemctl enable --now iptables"}
  ],
  "checks": [
   {"node": "ISP", "note": "ответ от приложения HQ-SRV", "code": "curl -sI http://{{HQ_RTR_WAN.ip}}:8080 | head -3"},
   {"node": "ISP", "note": "ответ от testapp BR-SRV", "code": "curl -sI http://{{BR_RTR_WAN.ip}}:8080 | head -3"}
  ]
 },
 {
  "id": "m2t9",
  "num": "2.9",
  "title": "Яндекс Браузер на HQ-CLI",
  "nodes": ["HQ-CLI"],
  "desc": "Установка Яндекс Браузера из репозитория ALT Linux p11.",
  "blocks": [
   {"title": "Установка из репозитория", "node": "HQ-CLI", "code": "apt-get update && apt-get install -y yandex-browser-stable\nrpm -q yandex-browser-stable"}
  ],
  "checks": [
   {"node": "HQ-CLI", "note": "пакет установлен", "code": "rpm -qa | grep yandex"}
  ]
 }
];

