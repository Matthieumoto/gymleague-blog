#!/bin/sh
# Lance tous les tests de régression de sécurité (sans réseau).
cd "$(dirname "$0")" || exit 1
rc=0
for t in crawl_ssrf admin_login admin_login_success reserved_name csv_export indexnow_hosts; do
    echo "== $t"
    php "$t.php" || rc=1
done
exit $rc
