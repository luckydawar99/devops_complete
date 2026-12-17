// Runs ONCE, only when the data volume is empty (first start). Creates one DB user per service.
const e = process.env;
[
  ['users_db', 'user_svc', e.USER_DB_PASSWORD],
  ['orders_db', 'order_svc', e.ORDER_DB_PASSWORD],
  ['payments_db', 'payment_svc', e.PAYMENT_DB_PASSWORD],
  ['admin_db', 'admin_svc', e.ADMIN_DB_PASSWORD],
].forEach(([dbName, user, pwd]) => {
  db.getSiblingDB(dbName).createUser({ user, pwd, roles: [{ role: 'readWrite', db: dbName }] });
  print(`created user ${user} on ${dbName}`);
});
