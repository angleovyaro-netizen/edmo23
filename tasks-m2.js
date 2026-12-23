window.TASKS_M2 = [
 {
  "id": "m2t0",
  "num": "2.0",
  "title": "Экспресс-аудит стенда перед стартом (1 команда на узел)",
  "nodes": [
   "ISP",
   "HQ-RTR",
   "BR-RTR",
   "BR-FW",
   "HQ-SRV",
   "BR-SRV",
   "HQ-CLI"
  ],
  "desc": "Все пакеты уже установлены в образах КИМ. Проверь состояние домена на BR-SRV ({{BR_SRV.ip}}): если samba-tool domain info отвечает — пропускай шаг 2.1.Б и сразу создавай пользователей.",
  "blocks": [
   {
    "title": "Проверка домена, сети и дисков на BR-SRV",
    "node": "BR-SRV",
    "code": "samba-tool domain info 127.0.0.1 && samba-tool user list || echo 'DC НЕ ПОДНЯТ -> СМ. 2.1.Б'\nip -c -br a && ip route"
   },
   {
    "title": "Проверка маршрутизации на BR-FW (между BR-RTR и BR-SRV)",
    "node": "BR-FW",
    "code": "sysctl net.ipv4.ip_forward\nip -c -br a && ip route"
   },
   {
    "title": "Проверка дисков, SSH и веб-стека на HQ-SRV",
    "node": "HQ-SRV",
    "code": "lsblk -d -o NAME,SIZE,TYPE\nss -tlnp | grep -E '({{SSH_PORT}}|80|3306)'\nsystemctl is-active mariadb httpd2"
   },
   {
    "title": "Проверка сети, DHCP и DNS на HQ-CLI",
    "node": "HQ-CLI",
    "code": "ip -c -br a && ip route\ncat /etc/resolv.conf\nhost hq-srv.{{DOMAIN}} {{BR_SRV.ip}}"
   }
  ],
  "checks": []
 },
 {
  "id": "m2t1",
  "num": "2.1",
  "title": "Samba AD DC, пользователи hquser1..5, политика и ввод HQ-CLI",
  "nodes": [
   "BR-SRV",
   "HQ-CLI"
  ],
  "desc": "Максимально автоматизировано: развёртывание DC (если отсутствует), политика паролей, создание hquser1..5 + группы hq, постоянный DNS в etcnet ({{BR_SRV.ip}}), нативный ввод HQ-CLI через system-auth и настройка sudo для hq.",
  "blocks": [
   {
    "title": "Вариант А (если DC УЖЕ есть): политика паролей, пользователи и группа hq",
    "node": "BR-SRV",
    "code": "samba-tool domain passwordsettings set --min-pwd-length=8\nsamba-tool domain passwordsettings set --lockout-threshold=5\nsamba-tool domain passwordsettings set --account-lockout-duration=30\nfor i in 1 2 3 4 5; do\n  samba-tool user create hquser$i '{{PASS}}' --given-name=\"HQ User $i\" --surname=\"User$i\"\n  samba-tool user setexpiry hquser$i --noexpiry\ndone\nsamba-tool group add hq\nsamba-tool group addmembers hq hquser1,hquser2,hquser3,hquser4,hquser5\nsamba-tool group listmembers hq"
   },
   {
    "title": "Вариант Б (ТОЛЬКО если DC не поднят): полный сброс и провижининг",
    "node": "BR-SRV",
    "code": "for s in samba smb nmb winbind krb5kdc slapd bind; do systemctl disable --now $s 2>/dev/null || true; done\nrm -rf /etc/samba/smb.conf /var/lib/samba/* /var/cache/samba/*\nmkdir -p /var/lib/samba/sysvol\nsamba-tool domain provision --use-rfc2307 --realm={{REALM}} --domain={{NETBIOS}} --server-role=dc --dns-backend=SAMBA_INTERNAL --adminpass='{{PASS}}'\nsed -i 's/dns forwarder =.*/dns forwarder = {{EXT_DNS}}/' /etc/samba/smb.conf\ncp /var/lib/samba/private/krb5.conf /etc/krb5.conf\nprintf 'search {{DOMAIN}}\\nnameserver 127.0.0.1\\n' > /etc/net/ifaces/{{IF_BRSRV}}/resolv.conf\nsystemctl restart network && systemctl enable --now samba\necho '{{PASS}}' | kinit administrator@{{REALM}} && klist",
    "danger": true
   },
   {
    "title": "Ввод HQ-CLI в домен, короткие имена и права sudo для hq (всё в одном)",
    "node": "HQ-CLI",
    "code": "printf 'search {{DOMAIN}}\\nnameserver {{BR_SRV.ip}}\\n' > /etc/net/ifaces/{{IF_HQCLI}}/resolv.conf\nsystemctl restart network\nsystem-auth write ad {{DOMAIN}} HQ-CLI {{NETBIOS}} Administrator '{{PASS}}'\nsed -i 's/use_fully_qualified_names = True/use_fully_qualified_names = False/' /etc/sssd/sssd.conf\nsed -i 's|fallback_homedir = /home/%u@%d|fallback_homedir = /home/%u|' /etc/sssd/sssd.conf\ngrep -q 'pam_mkhomedir.so' /etc/pam.d/system-auth || echo 'session optional pam_mkhomedir.so skel=/etc/skel umask=0077' >> /etc/pam.d/system-auth\nsystemctl enable --now sssd && systemctl restart sssd\ncontrol nss-role enabled\nroleadd hq wheel\nprintf '%%hq ALL=(ALL) NOPASSWD:/usr/bin/cat,/usr/bin/grep,/usr/bin/id\\n' > /etc/sudoers.d/hq\nchmod 440 /etc/sudoers.d/hq && visudo -cf /etc/sudoers.d/hq"
   }
  ],
  "checks": [
   {
    "node": "BR-SRV",
    "note": "Проверка домена и группы hq",
    "code": "samba-tool domain info 127.0.0.1 && samba-tool group listmembers hq"
   },
   {
    "node": "HQ-CLI",
    "note": "Проверка доменного пользователя и sudo без пароля",
    "code": "id hquser1 && su - hquser1 -c 'sudo -n id'"
   }
  ]
 },
 {
  "id": "m2t2",
  "num": "2.2",
  "title": "RAID-0 на /dev/md0 из двух дисков и монтирование в /raid",
  "nodes": [
   "HQ-SRV"
  ],
  "desc": "Автоматическая сборка RAID-0 из двух пустых дисков по 1 ГБ (/dev/sdb и /dev/sdc — проверь lsblk перед запуском), запись в /etc/mdadm.conf и /etc/fstab.",
  "blocks": [
   {
    "title": "Проверить имена дисков (перед сборкой)",
    "node": "HQ-SRV",
    "code": "lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINT"
   },
   {
    "title": "Собрать RAID-0, отформатировать в ext4 и смонтировать в /raid",
    "node": "HQ-SRV",
    "code": "mdadm --create --verbose --run /dev/md0 -l 0 -n 2 /dev/sdb /dev/sdc\necho 'DEVICE partitions' > /etc/mdadm.conf\nmdadm --detail --scan --verbose >> /etc/mdadm.conf\nmkfs.ext4 -F /dev/md0\nmkdir -p /raid\ngrep -q '/raid' /etc/fstab || echo '/dev/md0 /raid ext4 defaults 0 0' >> /etc/fstab\nmount -av && df -h /raid",
    "danger": true
   }
  ],
  "checks": [
   {
    "node": "HQ-SRV",
    "note": "Массив active raid0 и смонтирован",
    "code": "cat /proc/mdstat && df -h /raid"
   }
  ]
 },
 {
  "id": "m2t3",
  "num": "2.3",
  "title": "NFS-сервер на HQ-SRV и монтирование на HQ-CLI",
  "nodes": [
   "HQ-SRV",
   "HQ-CLI"
  ],
  "desc": "Экспорт /raid/nfs для подсети клиентов {{HQ_RTR_V200.net}}/{{HQ_RTR_V200.pfx}} и автомонтирование в /mnt/nfs с _netdev.",
  "blocks": [
   {
    "title": "Настройка и запуск NFS-сервера",
    "node": "HQ-SRV",
    "code": "mkdir -p /raid/nfs && chmod 777 /raid/nfs\necho '/raid/nfs {{HQ_RTR_V200.net}}/{{HQ_RTR_V200.pfx}}(rw,sync,no_subtree_check,no_root_squash)' > /etc/exports\nexportfs -arv\nsystemctl enable --now rpcbind nfs-server\nshowmount -e localhost"
   },
   {
    "title": "Монтирование NFS на клиенте через fstab (_netdev)",
    "node": "HQ-CLI",
    "code": "mkdir -p /mnt/nfs && chmod 777 /mnt/nfs\nsystemctl enable --now rpcbind\ngrep -q '/mnt/nfs' /etc/fstab || echo '{{HQ_SRV.ip}}:/raid/nfs /mnt/nfs nfs defaults,_netdev 0 0' >> /etc/fstab\nmount -av && df -h /mnt/nfs"
   }
  ],
  "checks": [
   {
    "node": "HQ-CLI",
    "note": "Тест записи в общую папку",
    "code": "touch /mnt/nfs/test_ok && ls -l /mnt/nfs/test_ok"
   }
  ]
 },
 {
  "id": "m2t4",
  "num": "2.4",
  "title": "Служба точного времени chrony (ISP сервер + 4 клиента)",
  "nodes": [
   "ISP",
   "HQ-SRV",
   "HQ-CLI",
   "BR-RTR",
   "BR-SRV"
  ],
  "desc": "ISP раздаёт время со stratum 5, клиенты синхронизируются с ISP.",
  "blocks": [
   {
    "title": "Сервер времени и правила iptables на ISP",
    "node": "ISP",
    "code": "printf 'pool {{NTP_POOL}} iburst\\nlocal stratum 5\\nallow all\\n' > /etc/chrony.conf\nsystemctl enable --now chronyd && systemctl restart chronyd\niptables -C INPUT -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null || iptables -I INPUT 1 -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT\niptables -C INPUT -p udp --dport 123 -j ACCEPT 2>/dev/null || iptables -A INPUT -p udp --dport 123 -j ACCEPT\niptables-save > /etc/sysconfig/iptables\nsystemctl enable --now iptables"
   },
   {
    "title": "Клиент на HQ-SRV",
    "node": "HQ-SRV",
    "code": "sed -i 's/^pool /#pool /g; s/^server /#server /g' /etc/chrony.conf\necho 'server {{ISP_HQ.ip}} iburst' >> /etc/chrony.conf\nsystemctl enable --now chronyd && systemctl restart chronyd"
   },
   {
    "title": "Клиент на HQ-CLI",
    "node": "HQ-CLI",
    "code": "sed -i 's/^pool /#pool /g; s/^server /#server /g' /etc/chrony.conf\necho 'server {{ISP_HQ.ip}} iburst' >> /etc/chrony.conf\nsystemctl enable --now chronyd && systemctl restart chronyd"
   },
   {
    "title": "Клиент на BR-RTR",
    "node": "BR-RTR",
    "code": "sed -i 's/^pool /#pool /g; s/^server /#server /g' /etc/chrony.conf\necho 'server {{ISP_BR.ip}} iburst' >> /etc/chrony.conf\nsystemctl enable --now chronyd && systemctl restart chronyd"
   },
   {
    "title": "Клиент на BR-SRV",
    "node": "BR-SRV",
    "code": "sed -i 's/^pool /#pool /g; s/^server /#server /g' /etc/chrony.conf\necho 'server {{ISP_BR.ip}} iburst' >> /etc/chrony.conf\nsystemctl enable --now chronyd && systemctl restart chronyd"
   }
  ],
  "checks": [
   {
    "node": "ISP",
    "note": "Stratum: 5",
    "code": "chronyc tracking"
   },
   {
    "node": "HQ-SRV",
    "note": "Символ * возле {{ISP_HQ.ip}}",
    "code": "chronyc sources -v"
   },
   {
    "node": "BR-SRV",
    "note": "Символ * возле {{ISP_BR.ip}}",
    "code": "chronyc sources -v"
   }
  ]
 },
 {
  "id": "m2t5",
  "num": "2.5",
  "title": "Ansible на BR-SRV: инвентарь и авто-рассылка SSH-ключей",
  "nodes": [
   "BR-SRV"
  ],
  "desc": "Полностью неинтерактивная настройка Ansible (ansible.cfg, hosts, генерация ключа и рассылка через sshpass на все 4 узла).",
  "blocks": [
   {
    "title": "Конфиг, инвентарь, ключи и проверка ping (одним блоком)",
    "node": "BR-SRV",
    "code": "mkdir -p /etc/ansible/PC-INFO /root/.ssh && chmod 700 /root/.ssh\ncat > /etc/ansible/ansible.cfg <<'EOF'\n[defaults]\ninventory          = /etc/ansible/hosts\nhost_key_checking  = False\ninterpreter_python = auto_silent\nremote_user        = sshuser\nprivate_key_file   = /root/.ssh/id_rsa\nEOF\ncat > /etc/ansible/hosts <<'EOF'\n[all]\nhq-srv.{{DOMAIN}}  ansible_host={{HQ_SRV.ip}}     ansible_user=sshuser   ansible_port={{SSH_PORT}}\nhq-cli.{{DOMAIN}}  ansible_host={{HQ_CLI.ip}}     ansible_user=sshuser   ansible_port=22\nhq-rtr.{{DOMAIN}}  ansible_host={{HQ_RTR_WAN.ip}} ansible_user=net_admin ansible_port=22\nbr-rtr.{{DOMAIN}}  ansible_host={{BR_RTR_WAN.ip}} ansible_user=net_admin ansible_port=22\nEOF\n[ -f /root/.ssh/id_rsa ] || ssh-keygen -t rsa -b 4096 -N '' -f /root/.ssh/id_rsa\nsshpass -p '{{PASS}}' ssh-copy-id -o StrictHostKeyChecking=no -p {{SSH_PORT}} sshuser@{{HQ_SRV.ip}}\nsshpass -p '{{PASS}}' ssh-copy-id -o StrictHostKeyChecking=no -p 22 sshuser@{{HQ_CLI.ip}}\nsshpass -p '{{PASS}}' ssh-copy-id -o StrictHostKeyChecking=no -p 22 net_admin@{{HQ_RTR_WAN.ip}}\nsshpass -p '{{PASS}}' ssh-copy-id -o StrictHostKeyChecking=no -p 22 net_admin@{{BR_RTR_WAN.ip}}\nansible all -m ping"
   }
  ],
  "checks": [
   {
    "node": "BR-SRV",
    "note": "Должно вернуть 4",
    "code": "ansible all -m ping | grep -c pong"
   }
  ]
 },
 {
  "id": "m2t6",
  "num": "2.6",
  "title": "Docker-приложение testapp + MariaDB на BR-SRV ({{BR_SRV.ip}})",
  "nodes": [
   "BR-SRV"
  ],
  "desc": "Загрузка образов с ISO, генерация compose.yaml (порт 8080:8000, том db_data, restart: always) и запуск.",
  "blocks": [
   {
    "title": "Загрузка образов и запуск Docker Compose",
    "node": "BR-SRV",
    "code": "systemctl enable --now docker.service\nmount /dev/sr0 /mnt 2>/dev/null || true\n[ -f /mnt/docker/site_latest.tar ] && docker load -i /mnt/docker/site_latest.tar\n[ -f /mnt/docker/mariadb_latest.tar ] && docker load -i /mnt/docker/mariadb_latest.tar\nmkdir -p /opt/docker\ncat > /opt/docker/compose.yaml <<'EOF'\nservices:\n  testapp:\n    image: site:latest\n    container_name: testapp\n    restart: always\n    ports:\n      - '8080:8000'\n    environment:\n      DB_TYPE: maria\n      DB_HOST: db\n      DB_PORT: '3306'\n      DB_NAME: appdb_maria\n      DB_USER: webapp\n      DB_PASS: {{PASS}}\n    depends_on:\n      - db\n  db:\n    image: mariadb:10.11\n    container_name: db\n    restart: always\n    volumes:\n      - db_data:/var/lib/mysql\n    environment:\n      MARIADB_ROOT_PASSWORD: {{PASS}}\n      MARIADB_DATABASE: appdb_maria\n      MARIADB_USER: webapp\n      MARIADB_PASSWORD: {{PASS}}\n\nvolumes:\n  db_data:\nEOF\ncd /opt/docker && docker compose up -d && sleep 8 && docker compose ps"
   }
  ],
  "checks": [
   {
    "node": "BR-SRV",
    "note": "Статус Up и HTTP-ответ",
    "code": "docker compose -f /opt/docker/compose.yaml ps && curl -sI http://127.0.0.1:8080 | head -3"
   },
   {
    "node": "HQ-CLI",
    "note": "Проверка по сети на BR-SRV",
    "code": "curl -sI http://{{BR_SRV.ip}}:8080 | head -3"
   }
  ]
 },
 {
  "id": "m2t7",
  "num": "2.7",
  "title": "Веб-приложение LAMP (Apache2 + MariaDB + dump.sql) на HQ-SRV",
  "nodes": [
   "HQ-SRV"
  ],
  "desc": "Копирование сайта с ISO в /var/www/html/, создание БД db и пользователя user (пароль password), импорт дампа.",
  "blocks": [
   {
    "title": "Копирование файлов сайта, настройка БД и запуск служб",
    "node": "HQ-SRV",
    "code": "systemctl enable --now mysqld httpd2\nmount /dev/sr0 /mnt 2>/dev/null || true\ncp -rf /mnt/web/* /var/www/html/ 2>/dev/null || true\nmariadb -u root -e \"CREATE DATABASE IF NOT EXISTS db; CREATE USER IF NOT EXISTS 'user'@'localhost' IDENTIFIED BY 'password'; GRANT ALL PRIVILEGES ON db.* TO 'user'@'localhost'; FLUSH PRIVILEGES;\"\n[ -f /var/www/html/dump.sql ] && mariadb -u root db < /var/www/html/dump.sql\n[ -f /mnt/web/dump.sql ] && mariadb -u root db < /mnt/web/dump.sql\nsystemctl restart mysqld httpd2"
   }
  ],
  "checks": [
   {
    "node": "HQ-SRV",
    "note": "HTTP 200 и таблицы в БД",
    "code": "curl -sI http://127.0.0.1/ | head -3 && mariadb -u user -ppassword -D db -e 'SHOW TABLES;'"
   }
  ]
 },
 {
  "id": "m2t8",
  "num": "2.8",
  "title": "Проброс портов DNAT (8080 и {{SSH_PORT}}) на HQ-RTR, BR-RTR и BR-FW",
  "nodes": [
   "HQ-RTR",
   "BR-RTR",
   "BR-FW"
  ],
  "desc": "Настройка DNAT + FORWARD (включая ESTABLISHED,RELATED) на HQ-RTR -> {{HQ_SRV.ip}}, BR-RTR -> {{BR_SRV.ip}} и разрешение транзита на BR-FW.",
  "blocks": [
   {
    "title": "Проброс портов на HQ-RTR",
    "node": "HQ-RTR",
    "code": "iptables -t nat -C PREROUTING -i {{IF_HQRTR_WAN}} -p tcp --dport 8080 -j DNAT --to-destination {{HQ_SRV.ip}}:80 2>/dev/null || iptables -t nat -A PREROUTING -i {{IF_HQRTR_WAN}} -p tcp --dport 8080 -j DNAT --to-destination {{HQ_SRV.ip}}:80\niptables -C FORWARD -d {{HQ_SRV.ip}} -p tcp --dport 80 -j ACCEPT 2>/dev/null || iptables -A FORWARD -d {{HQ_SRV.ip}} -p tcp --dport 80 -j ACCEPT\niptables -t nat -C PREROUTING -i {{IF_HQRTR_WAN}} -p tcp --dport {{SSH_PORT}} -j DNAT --to-destination {{HQ_SRV.ip}}:{{SSH_PORT}} 2>/dev/null || iptables -t nat -A PREROUTING -i {{IF_HQRTR_WAN}} -p tcp --dport {{SSH_PORT}} -j DNAT --to-destination {{HQ_SRV.ip}}:{{SSH_PORT}}\niptables -C FORWARD -d {{HQ_SRV.ip}} -p tcp --dport {{SSH_PORT}} -j ACCEPT 2>/dev/null || iptables -A FORWARD -d {{HQ_SRV.ip}} -p tcp --dport {{SSH_PORT}} -j ACCEPT\niptables -C FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null || iptables -I FORWARD 1 -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT\niptables-save > /etc/sysconfig/iptables && systemctl enable --now iptables"
   },
   {
    "title": "Проброс портов на BR-RTR (на {{BR_SRV.ip}})",
    "node": "BR-RTR",
    "code": "iptables -t nat -C PREROUTING -i {{IF_BRRTR_WAN}} -p tcp --dport 8080 -j DNAT --to-destination {{BR_SRV.ip}}:8080 2>/dev/null || iptables -t nat -A PREROUTING -i {{IF_BRRTR_WAN}} -p tcp --dport 8080 -j DNAT --to-destination {{BR_SRV.ip}}:8080\niptables -C FORWARD -d {{BR_SRV.ip}} -p tcp --dport 8080 -j ACCEPT 2>/dev/null || iptables -A FORWARD -d {{BR_SRV.ip}} -p tcp --dport 8080 -j ACCEPT\niptables -t nat -C PREROUTING -i {{IF_BRRTR_WAN}} -p tcp --dport {{SSH_PORT}} -j DNAT --to-destination {{BR_SRV.ip}}:{{SSH_PORT}} 2>/dev/null || iptables -t nat -A PREROUTING -i {{IF_BRRTR_WAN}} -p tcp --dport {{SSH_PORT}} -j DNAT --to-destination {{BR_SRV.ip}}:{{SSH_PORT}}\niptables -C FORWARD -d {{BR_SRV.ip}} -p tcp --dport {{SSH_PORT}} -j ACCEPT 2>/dev/null || iptables -A FORWARD -d {{BR_SRV.ip}} -p tcp --dport {{SSH_PORT}} -j ACCEPT\niptables -C FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null || iptables -I FORWARD 1 -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT\niptables-save > /etc/sysconfig/iptables && systemctl enable --now iptables"
   },
   {
    "title": "Разрешение транзита через BR-FW к {{BR_SRV.ip}}",
    "node": "BR-FW",
    "code": "iptables -C FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT 2>/dev/null || iptables -I FORWARD 1 -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT\niptables -C FORWARD -d {{BR_SRV.ip}} -p tcp -m multiport --dports 8080,{{SSH_PORT}},53,88,389,445 -j ACCEPT 2>/dev/null || iptables -A FORWARD -d {{BR_SRV.ip}} -p tcp -m multiport --dports 8080,{{SSH_PORT}},53,88,389,445 -j ACCEPT\niptables -C FORWARD -d {{BR_SRV.ip}} -p udp -m multiport --dports 53,88,123,389 -j ACCEPT 2>/dev/null || iptables -A FORWARD -d {{BR_SRV.ip}} -p udp -m multiport --dports 53,88,123,389 -j ACCEPT\niptables-save > /etc/sysconfig/iptables && systemctl enable --now iptables"
   }
  ],
  "checks": [
   {
    "node": "ISP",
    "note": "Доступность HQ-SRV и BR-SRV через WAN роутеров",
    "code": "curl -sI http://{{HQ_RTR_WAN.ip}}:8080 | head -1 && curl -sI http://{{BR_RTR_WAN.ip}}:8080 | head -1"
   }
  ]
 },
 {
  "id": "m2t9",
  "num": "2.9",
  "title": "Проверка Яндекс Браузера на HQ-CLI",
  "nodes": [
   "HQ-CLI"
  ],
  "desc": "Браузер уже предустановлен в образе; проверяем наличие пакета.",
  "blocks": [
   {
    "title": "Проверить установленный пакет Яндекс Браузера",
    "node": "HQ-CLI",
    "code": "rpm -qa | grep -i yandex"
   }
  ],
  "checks": [
   {
    "node": "HQ-CLI",
    "note": "Пакет yandex-browser присутствует",
    "code": "which yandex-browser-stable || which yandex-browser"
   }
  ]
 }
];
