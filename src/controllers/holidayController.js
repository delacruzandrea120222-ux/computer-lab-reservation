
const NAGER_DATE_API = "https://nagerholidays.com/api/v4";
const NAGER_BACKUP_API = "https://date.nager.at/api/v3";

// FETCH HOLIDAYS USING PRIMARY API, THEN BACKUP API
const fetchPublicHolidays = async (year) => {
  const urls = [
    `${NAGER_DATE_API}/Holidays/PH/${year}`,
    `${NAGER_BACKUP_API}/PublicHolidays/${year}/PH`
  ];

  let lastError;

  for (const url of urls) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(8000)
      });

      if (!response.ok) {
        throw new Error(`Holiday API returned status ${response.status}`);
      }

      const data = await response.json();

      const holidays = Array.isArray(data)
        ? data
        : Array.isArray(data.holidays)
          ? data.holidays
          : null;

      if (!holidays) {
        throw new Error("Invalid holiday API response.");
      }

      console.log("Public holidays retrieved successfully:", url);

      return holidays;

    } catch (error) {
      lastError = error;
      console.error("Holiday API failed:", url, error.message);
    }
  }

  throw lastError || new Error("All holiday APIs are unavailable.");
};

// GET PUBLIC HOLIDAYS
export const getPublicHolidays = async (req, res) => {
  try {
    const year = Number(req.params.year);

    if (
      !Number.isInteger(year) ||
      year < 2000 ||
      year > 2100
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid year. Please provide a year between 2000 and 2100."
      });
    }

    const holidays = await fetchPublicHolidays(year);

    return res.status(200).json({
      success: true,
      countryCode: "PH",
      year,
      totalHolidays: holidays.length,
      holidays
    });

  } catch (error) {
    console.error("Public Holiday API Error:", error);

    return res.status(502).json({
      success: false,
      message: "Unable to retrieve public holidays. Please try again later."
    });
  }
};
