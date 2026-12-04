public class LogisticsLocationDto
{
    public string LocationId { get; set; } = "";
    public string LocationName { get; set; } = "";
    public string FloorId { get; set; } = "";
    public string ZoneId { get; set; } = "";
}

public class LogisticsCreateRequest
{
    public string Process { get; set; } = "";
    public string BedNo { get; set; } = "";
    public string CategoryId { get; set; } = "";
    public string RequestDate { get; set; } = "";
    public string RequestTime { get; set; } = "";
    public string VehicleNumber { get; set; } = "";
    public string PickupLocation { get; set; } = "";
    public string ContactNo { get; set; } = "";
    public string Destination { get; set; } = "";
    public string Reason { get; set; } = "";
    public string Remarks { get; set; } = "";
    public int Quantity { get; set; } = 1;
}

public class LogisticsCreateResult
{
    public bool Success { get; set; }
    public string RequestNo { get; set; } = "";
    public string Result { get; set; } = "";
    public string Category { get; set; } = "";
}