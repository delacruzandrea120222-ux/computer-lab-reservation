
import express from "express";
import multer from "multer";

import {
  getAllComputerUnits,
  addComputerUnit,
  updateComputerUnit,
  deleteComputerUnit,
  importComputerUnits
} from "../controllers/computerUnitController.js";

import {
  downloadComputerUnitTemplate
} from "../controllers/computerUnitTemplateController.js";

const router = express.Router();

// EXCEL FILE UPLOAD CONFIGURATION
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024
  },
  fileFilter: (req, file, callback) => {
    const allowedExtensions = [".xlsx", ".csv"];

    const extension = file.originalname
      .toLowerCase()
      .slice(file.originalname.lastIndexOf("."));

    if (allowedExtensions.includes(extension)) {
      callback(null, true);
    } else {
      callback(
        new Error("Only Excel (.xlsx) and CSV (.csv) files are allowed.")
      );
    }
  }
});

// DOWNLOAD EXCEL TEMPLATE
router.get("/template", downloadComputerUnitTemplate);

// GET ALL COMPUTER UNITS
router.get("/", getAllComputerUnits);

// ADD COMPUTER UNIT
router.post("/", addComputerUnit);

// BULK IMPORT COMPUTER UNITS
router.post("/import", upload.single("file"), importComputerUnits);

// UPDATE COMPUTER UNIT
router.put("/:id", updateComputerUnit);

// DELETE COMPUTER UNIT
router.delete("/:id", deleteComputerUnit);

export default router;
