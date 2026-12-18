
import db from "../db/database.js";
import ExcelJS from "exceljs";
import { Readable } from "node:stream";

// PAGINATION SETTINGS
const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

// CHECK ADMIN ACCESS
const isAdmin = (req, res) => {
  if (!req.session.user) {
    res.status(401).json({
      success: false,
      message: "Please login first."
    });
    return false;
  }

  if (req.session.user.role !== "admin") {
    res.status(403).json({
      success: false,
      message: "Administrator access required."
    });
    return false;
  }

  return true;
};

// GET ALL COMPUTER UNITS
// Any logged-in user can view computer units.
// Pagination is optional to preserve existing API compatibility.
export const getAllComputerUnits = (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({
      success: false,
      message: "Please login first."
    });
  }

  try {
    const paginationRequested =
      req.query.page !== undefined ||
      req.query.limit !== undefined;

    // LEGACY RESPONSE: RETURN ALL UNITS
    // This keeps existing frontend requests working.
    if (!paginationRequested) {
      const units = db.prepare(`
        SELECT
          computer_units.*,
          laboratories.lab_name,
          laboratories.room_number
        FROM computer_units
        JOIN laboratories
          ON computer_units.laboratory_id = laboratories.id
        ORDER BY computer_units.id DESC
      `).all();

      return res.json({
        success: true,
        units
      });
    }

    // VALIDATE PAGINATION PARAMETERS
    const page = req.query.page === undefined
      ? DEFAULT_PAGE
      : Number(req.query.page);

    const limit = req.query.limit === undefined
      ? DEFAULT_LIMIT
      : Number(req.query.limit);

    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > MAX_LIMIT
    ) {
      return res.status(400).json({
        success: false,
        message: `Invalid pagination parameters. Page must be a positive integer and limit must be between 1 and ${MAX_LIMIT}.`
      });
    }

    // GET TOTAL NUMBER OF COMPUTER UNITS
    const countResult = db.prepare(`
      SELECT COUNT(*) AS total
      FROM computer_units
    `).get();

    const totalItems = countResult.total;
    const totalPages = Math.ceil(totalItems / limit);
    const offset = (page - 1) * limit;

    // GET COMPUTER UNITS FOR THE REQUESTED PAGE
    const units = db.prepare(`
      SELECT
        computer_units.*,
        laboratories.lab_name,
        laboratories.room_number
      FROM computer_units
      JOIN laboratories
        ON computer_units.laboratory_id = laboratories.id
      ORDER BY computer_units.id DESC
      LIMIT ? OFFSET ?
    `).all(limit, offset);

    return res.json({
      success: true,
      units,
      pagination: {
        currentPage: page,
        itemsPerPage: limit,
        totalItems,
        totalPages,
        hasPreviousPage: page > 1,
        hasNextPage: page < totalPages
      }
    });

  } catch (error) {
    console.error("Get computer units error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve computer units."
    });
  }
};

// ADD COMPUTER UNIT
export const addComputerUnit = (req, res) => {
  if (!isAdmin(req, res)) return;

  try {
    const {
      unit_name,
      unit_code,
      laboratory_id,
      processor,
      ram,
      storage,
      status,
      notes
    } = req.body;

    if (
      !unit_name?.trim() ||
      !unit_code?.trim() ||
      !laboratory_id
    ) {
      return res.status(400).json({
        success: false,
        message: "Unit name, unit code, and laboratory are required."
      });
    }

    const laboratory = db.prepare(`
      SELECT id FROM laboratories WHERE id = ?
    `).get(laboratory_id);

    if (!laboratory) {
      return res.status(404).json({
        success: false,
        message: "Laboratory not found."
      });
    }

    const validStatuses = [
      "available",
      "in_use",
      "maintenance"
    ];

    const unitStatus = status || "available";

    if (!validStatuses.includes(unitStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid computer unit status."
      });
    }

    const result = db.prepare(`
      INSERT INTO computer_units (
        unit_name,
        unit_code,
        laboratory_id,
        processor,
        ram,
        storage,
        status,
        notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      unit_name.trim(),
      unit_code.trim(),
      laboratory_id,
      processor || "",
      ram || "",
      storage || "",
      unitStatus,
      notes || ""
    );

    return res.status(201).json({
      success: true,
      message: "Computer unit added successfully.",
      unitId: result.lastInsertRowid
    });

  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({
        success: false,
        message: "Unit code already exists."
      });
    }

    console.error("Add computer unit error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to add computer unit."
    });
  }
};

// READ EXCEL OR CSV FILE
const readImportFile = async (file) => {
  const workbook = new ExcelJS.Workbook();

  const extension = file.originalname
    .toLowerCase()
    .slice(file.originalname.lastIndexOf("."));

  if (extension === ".xlsx") {
    await workbook.xlsx.load(file.buffer);
  } else if (extension === ".csv") {
    await workbook.csv.read(
      Readable.from([file.buffer])
    );
  } else {
    throw new Error("Only .xlsx and .csv files are supported.");
  }

  const worksheet = workbook.worksheets[0];

  if (!worksheet || worksheet.rowCount < 2) {
    throw new Error("The file is empty or has no computer unit records.");
  }

  const headers = {};

  worksheet.getRow(1).eachCell((cell, columnNumber) => {
    const header = String(cell.value || "")
      .trim()
      .toLowerCase()
      .replace(/[_-]/g, " ")
      .replace(/\s+/g, " ");

    headers[header] = columnNumber;
  });

  const getValue = (row, possibleHeaders) => {
    for (const header of possibleHeaders) {
      const columnNumber = headers[header];

      if (columnNumber) {
        const cell = row.getCell(columnNumber);
        let value = cell.value;

        if (value && typeof value === "object") {
          if (value.text) {
            value = value.text;
          } else if (value.result !== undefined) {
            value = value.result;
          } else if (Array.isArray(value.richText)) {
            value = value.richText
              .map(item => item.text)
              .join("");
          }
        }

        return String(value ?? "").trim();
      }
    }

    return "";
  };

  const records = [];

  for (
    let rowNumber = 2;
    rowNumber <= worksheet.rowCount;
    rowNumber++
  ) {
    const row = worksheet.getRow(rowNumber);

    if (!row.hasValues) continue;

    records.push({
      rowNumber,
      unit_code: getValue(row, [
        "unit code",
        "computer code",
        "code"
      ]),
      unit_name: getValue(row, [
        "computer name",
        "unit name",
        "name"
      ]),
      laboratory: getValue(row, [
        "laboratory",
        "lab",
        "laboratory code",
        "lab code",
        "laboratory id",
        "lab id"
      ]),
      processor: getValue(row, [
        "processor",
        "cpu"
      ]),
      ram: getValue(row, [
        "ram",
        "memory"
      ]),
      storage: getValue(row, [
        "storage",
        "hard drive"
      ]),
      status: getValue(row, [
        "status"
      ]) || "available",
      notes: getValue(row, [
        "notes",
        "remarks"
      ])
    });
  }

  return records;
};

// BULK IMPORT COMPUTER UNITS
export const importComputerUnits = async (req, res) => {
  if (!isAdmin(req, res)) return;

  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please select an Excel or CSV file."
      });
    }

    const records = await readImportFile(req.file);

    const laboratories = db.prepare(`
      SELECT id, lab_name, room_number
      FROM laboratories
    `).all();

    const findLaboratory = (value) => {
      const searchValue = String(value)
        .trim()
        .toLowerCase();

      return laboratories.find(lab => {
        const labName = String(lab.lab_name || "")
          .toLowerCase();

        const roomNumber = String(lab.room_number || "")
          .toLowerCase();

        const combined = `${labName} (${roomNumber})`;

        return (
          String(lab.id) === searchValue ||
          labName === searchValue ||
          roomNumber === searchValue ||
          combined === searchValue
        );
      });
    };

    const validStatuses = [
      "available",
      "in_use",
      "maintenance"
    ];

    const seenCodes = new Set();
    const validRecords = [];
    const errors = [];

    const checkExistingCode = db.prepare(`
      SELECT id
      FROM computer_units
      WHERE LOWER(unit_code) = LOWER(?)
    `);

    for (const record of records) {
      const code = record.unit_code.trim();
      const name = record.unit_name.trim();
      const laboratory = findLaboratory(record.laboratory);

      const status = record.status
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "_");

      const rowErrors = [];

      if (!code) {
        rowErrors.push("Unit Code is required.");
      }

      if (!name) {
        rowErrors.push("Computer Name is required.");
      }

      if (!record.laboratory) {
        rowErrors.push("Laboratory is required.");
      } else if (!laboratory) {
        rowErrors.push("Laboratory does not exist.");
      }

      if (!validStatuses.includes(status)) {
        rowErrors.push("Invalid status.");
      }

      if (code) {
        const normalizedCode = code.toLowerCase();

        if (seenCodes.has(normalizedCode)) {
          rowErrors.push(
            "Duplicate Unit Code in uploaded file."
          );
        } else {
          seenCodes.add(normalizedCode);
        }

        if (checkExistingCode.get(code)) {
          rowErrors.push(
            "Unit Code already exists in the database."
          );
        }
      }

      if (rowErrors.length > 0) {
        errors.push({
          row: record.rowNumber,
          unit_code: code || "(empty)",
          errors: rowErrors
        });

        continue;
      }

      validRecords.push({
        unit_name: name,
        unit_code: code,
        laboratory_id: laboratory.id,
        processor: record.processor,
        ram: record.ram,
        storage: record.storage,
        status,
        notes: record.notes
      });
    }

    if (validRecords.length > 0) {
      const insertUnit = db.prepare(`
        INSERT INTO computer_units (
          unit_name,
          unit_code,
          laboratory_id,
          processor,
          ram,
          storage,
          status,
          notes
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const importTransaction = db.transaction((units) => {
        for (const unit of units) {
          insertUnit.run(
            unit.unit_name,
            unit.unit_code,
            unit.laboratory_id,
            unit.processor,
            unit.ram,
            unit.storage,
            unit.status,
            unit.notes
          );
        }
      });

      importTransaction(validRecords);
    }

    return res.json({
      success: true,
      message: "Computer unit import completed.",
      importedCount: validRecords.length,
      skippedCount: errors.length,
      totalRows: records.length,
      errors
    });

  } catch (error) {
    console.error("Computer unit import error:", error);

    return res.status(500).json({
      success: false,
      message: error.message ||
        "Failed to import computer units."
    });
  }
};

// UPDATE COMPUTER UNIT
export const updateComputerUnit = (req, res) => {
  if (!isAdmin(req, res)) return;

  try {
    const { id } = req.params;

    const {
      unit_name,
      unit_code,
      laboratory_id,
      processor,
      ram,
      storage,
      status,
      notes
    } = req.body;

    if (
      !unit_name?.trim() ||
      !unit_code?.trim() ||
      !laboratory_id ||
      !status
    ) {
      return res.status(400).json({
        success: false,
        message: "Unit name, code, laboratory, and status are required."
      });
    }

    const validStatuses = [
      "available",
      "in_use",
      "maintenance"
    ];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid computer unit status."
      });
    }

    const laboratory = db.prepare(`
      SELECT id
      FROM laboratories
      WHERE id = ?
    `).get(laboratory_id);

    if (!laboratory) {
      return res.status(404).json({
        success: false,
        message: "Laboratory not found."
      });
    }

    const result = db.prepare(`
      UPDATE computer_units
      SET
        unit_name = ?,
        unit_code = ?,
        laboratory_id = ?,
        processor = ?,
        ram = ?,
        storage = ?,
        status = ?,
        notes = ?
      WHERE id = ?
    `).run(
      unit_name.trim(),
      unit_code.trim(),
      laboratory_id,
      processor || "",
      ram || "",
      storage || "",
      status,
      notes || "",
      id
    );

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Computer unit not found."
      });
    }

    return res.json({
      success: true,
      message: "Computer unit updated successfully."
    });

  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({
        success: false,
        message: "Unit code already exists."
      });
    }

    console.error("Update computer unit error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update computer unit."
    });
  }
};

// DELETE COMPUTER UNIT
export const deleteComputerUnit = (req, res) => {
  if (!isAdmin(req, res)) return;

  try {
    const { id } = req.params;

    const result = db.prepare(`
      DELETE FROM computer_units
      WHERE id = ?
    `).run(id);

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Computer unit not found."
      });
    }

    return res.json({
      success: true,
      message: "Computer unit deleted successfully."
    });

  } catch (error) {
    console.error("Delete computer unit error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete computer unit."
    });
  }
};
