
import ExcelJS from "exceljs";

export const downloadComputerUnitTemplate = async (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({
      success: false,
      message: "Please login first."
    });
  }

  if (req.session.user.role !== "admin") {
    return res.status(403).json({
      success: false,
      message: "Administrator access required."
    });
  }

  try {
    const workbook = new ExcelJS.Workbook();

    workbook.creator = "Computer Lab Reservation System";
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet("Computer Units");

    worksheet.columns = [
      { header: "Unit Code", key: "unit_code", width: 18 },
      { header: "Computer Name", key: "unit_name", width: 22 },
      { header: "Laboratory", key: "laboratory", width: 25 },
      { header: "Processor", key: "processor", width: 22 },
      { header: "RAM", key: "ram", width: 15 },
      { header: "Storage", key: "storage", width: 20 },
      { header: "Status", key: "status", width: 18 },
      { header: "Notes", key: "notes", width: 30 }
    ];

    worksheet.addRows([
      {
        unit_code: "PC_101",
        unit_name: "Computer 1",
        laboratory: "CL-01",
        processor: "Intel Core i5",
        ram: "8GB",
        storage: "512GB SSD",
        status: "available",
        notes: "Sample computer unit"
      },
      {
        unit_code: "PC_102",
        unit_name: "Computer 2",
        laboratory: "CL-01",
        processor: "Intel Core i5",
        ram: "8GB",
        storage: "512GB SSD",
        status: "in_use",
        notes: ""
      },
      {
        unit_code: "PC_201",
        unit_name: "Computer 1",
        laboratory: "CL-02",
        processor: "Intel Core i3",
        ram: "8GB",
        storage: "256GB SSD",
        status: "maintenance",
        notes: "For checking"
      }
    ]);

    const header = worksheet.getRow(1);

    header.font = {
      bold: true,
      color: { argb: "FFFFFFFF" }
    };

    header.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF243B70" }
    };

    worksheet.views = [
      { state: "frozen", ySplit: 1 }
    ];

    worksheet.autoFilter = {
      from: "A1",
      to: "H1"
    };

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    res.setHeader(
      "Content-Disposition",
      'attachment; filename="computer-unit-template.xlsx"'
    );

    await workbook.xlsx.write(res);
    res.end();

  } catch (error) {
    console.error("Download template error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to generate Excel template."
    });
  }
};
