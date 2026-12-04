namespace RecipeApi.Exceptions;

/// <summary>
/// A domain error the client caused, carrying the HTTP status it becomes,
/// the counterpart of Nest's <c>HttpException</c>.
/// </summary>
public class ApiException: Exception
{
    public int StatusCode { get; }

    public ApiException(int statusCode, string message) : base(message)
    {
        StatusCode = statusCode;
    }

    public ApiException(int statusCode, string message, Exception innerException)
        : base(message, innerException)
    {
        StatusCode = statusCode;
    }
}