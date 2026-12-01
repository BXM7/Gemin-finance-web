// GEMIN FINANCE — Export DEV SQLite for Standalone Web App
// Run this script in Scriptable on the iPhone that currently stores GEMIN FINANCE.
// It READS the DEV database only. It does not modify the database or upload it.

const fm = FileManager.local();
const docs = fm.documentsDirectory();
const folder = fm.joinPath(docs, "GEMIN_FINANCE_V24_DEV");
const dbPath = fm.joinPath(folder, "gemin_finance_v24_dev.sqlite");
const tempPath = fm.joinPath(docs, "GEMIN_FINANCE_WEB_IMPORT.sqlite");

async function show(title, message) {
  const a = new Alert();
  a.title = title;
  a.message = message;
  a.addAction("OK");
  await a.present();
}

try {
  if (!fm.fileExists(folder)) throw new Error("ไม่พบโฟลเดอร์ GEMIN_FINANCE_V24_DEV ใน Scriptable Local Storage");
  if (!fm.fileExists(dbPath)) throw new Error("ไม่พบไฟล์ gemin_finance_v24_dev.sqlite");
  const original = fm.read(dbPath);
  const originalBase64 = original.toBase64String();
  if (!originalBase64 || originalBase64.length < 1000) throw new Error("ไฟล์ฐานข้อมูลว่างหรือเล็กผิดปกติ");
  fm.write(tempPath, original);
  if (!fm.fileExists(tempPath)) throw new Error("สร้างไฟล์ส่งออกไม่สำเร็จ");
  const copiedBase64 = fm.read(tempPath).toBase64String();
  if (copiedBase64 !== originalBase64) {
    fm.remove(tempPath);
    throw new Error("ตรวจสอบสำเนาไม่ผ่าน ไฟล์ต้นฉบับไม่ได้ถูกแก้ไข");
  }
  const a = new Alert();
  a.title = "GEMIN FINANCE DATABASE READY";
  a.message = "ตรวจสอบสำเนาฐานข้อมูลแล้ว\nขนาด Base64: " + originalBase64.length + " ตัวอักษร\n\nกด Export เพื่อบันทึกไฟล์ SQLite ลง Files แล้วนำเข้าใน Web App";
  a.addAction("Export to Files");
  a.addCancelAction("Cancel");
  const choice = await a.present();
  if (choice === 0) {
    await DocumentPicker.export(tempPath);
    await show("EXPORT FLOW COMPLETE", "กลับไปที่ Files แล้วเลือกไฟล์ GEMIN_FINANCE_WEB_IMPORT.sqlite จากนั้นเปิด GEMIN FINANCE Web App และกด Import DB\n\nฐานข้อมูลต้นฉบับใน Scriptable ยังคงเดิม");
  }
} catch (e) {
  await show("EXPORT FAILED", String(e && e.message ? e.message : e));
}
